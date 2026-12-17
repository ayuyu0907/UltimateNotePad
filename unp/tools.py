"""Chapter 11 tools: calculation, task and calendar storage, unit conversion."""
from contextlib import closing
from datetime import date, time
from decimal import Decimal, InvalidOperation, localcontext
import re
import sqlite3
from flask import request, jsonify
from .core import app
from .db import connect_db, now_text, valid_id, jst_today


def fail(code='invalid', status=400):
    return jsonify(ok=False,error=code),status


def number(value):
    if not isinstance(value,str) or len(value)>80 or not re.fullmatch(r'[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d{1,3})?',value.strip()):
        raise ValueError('invalid_number')
    n=Decimal(value.strip())
    if not n.is_finite() or (n and abs(n.adjusted())>100): raise ValueError('out_of_range')
    return n


def display(n):
    if not n.is_finite() or (n and abs(n.adjusted())>200): raise ValueError('out_of_range')
    if not n: return '0'
    if n.adjusted()>20 or n.adjusted()<-12: return format(n.normalize(),'E')
    s=format(n,'f'); return s.rstrip('0').rstrip('.') if '.' in s else s


def calculate(left,operator,right):
    a,b=number(left),number(right)
    with localcontext() as ctx:
        ctx.prec=28
        if operator=='+': r=a+b
        elif operator=='-': r=a-b
        elif operator=='*': r=a*b
        elif operator=='/':
            if not b: raise ValueError('division_by_zero')
            r=a/b
        else: raise ValueError('invalid_operator')
        return display(r)


@app.post('/api/calculator')
def calculator():
    left,op,right=(request.form.get(k,'') for k in ('left','operator','right'))
    try: result=calculate(left,op,right)
    except (ValueError,ArithmeticError,InvalidOperation) as e: return fail(str(e) if isinstance(e,ValueError) else 'invalid_number')
    expression=f'{left.strip()} {op} {right.strip()}'
    with closing(connect_db()) as c,c:
        c.execute('INSERT INTO calculator_history(expression,result,created_at) VALUES (?,?,?)',(expression,result,now_text()))
        c.execute('DELETE FROM calculator_history WHERE id NOT IN (SELECT id FROM calculator_history ORDER BY id DESC LIMIT 100)')
    return jsonify(ok=True,result=result,expression=expression)


@app.get('/api/calculator/history')
def calculator_history():
    with closing(connect_db()) as c:
        c.row_factory=sqlite3.Row
        return jsonify(ok=True,items=[dict(r) for r in c.execute('SELECT * FROM calculator_history ORDER BY id DESC LIMIT 100')])


@app.post('/api/calculator/history/clear')
def clear_history():
    with closing(connect_db()) as c,c: c.execute('DELETE FROM calculator_history')
    return jsonify(ok=True)


# SI and common binary units. Values are strings to avoid float error.
UNITS={
 'length':{'mm':'0.001','cm':'0.01','m':'1','km':'1000','in':'0.0254','ft':'0.3048','mi':'1609.344'},
 'mass':{'mg':'0.000001','g':'0.001','kg':'1','t':'1000','oz':'0.028349523125','lb':'0.45359237'},
 'volume':{'mL':'0.001','L':'1','m³':'1000','US gal':'3.785411784'},
 'time':{'ms':'0.001','s':'1','min':'60','h':'3600','day':'86400'},
 'data':{'B':'1','KB':'1000','MB':'1000000','GB':'1000000000','TB':'1000000000000','KiB':'1024','MiB':'1048576','GiB':'1073741824','TiB':'1099511627776','bit':'0.125','kbit':'125','Mbit':'125000','Gbit':'125000000','Kibit':'128','Mibit':'131072','Gibit':'134217728','Mib':'131072','Gib':'134217728'},
 'temperature':{'°C':'','°F':'','K':''},
}


def convert(value,category,source,target):
    n=number(value)
    if category not in UNITS or source not in UNITS[category] or target not in UNITS[category]: raise ValueError('invalid_unit')
    with localcontext() as ctx:
        ctx.prec=28
        if category=='temperature':
            k=n if source=='K' else n+Decimal('273.15') if source=='°C' else (n-32)*5/9+Decimal('273.15')
            if k<0: raise ValueError('below_absolute_zero')
            r=k if target=='K' else k-Decimal('273.15') if target=='°C' else (k-Decimal('273.15'))*9/5+32
        else: r=n*Decimal(UNITS[category][source])/Decimal(UNITS[category][target])
        return display(r)


@app.get('/api/units')
def units(): return jsonify(ok=True,units={k:list(v) for k,v in UNITS.items()})


@app.post('/api/convert')
def conversion():
    try: result=convert(*(request.form.get(k,'') for k in ('value','category','source','target')))
    except (ValueError,ArithmeticError,InvalidOperation) as e: return fail(str(e) if isinstance(e,ValueError) else 'invalid_number')
    return jsonify(ok=True,result=result)


def iso_date(value, optional=False):
    if optional and not value: return None
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}',value): raise ValueError('invalid_date')
    return date.fromisoformat(value).isoformat()


def fields(kind):
    title=request.form.get('title','').strip(); desc=request.form.get('description','')
    if not 1<=len(title)<=300 or len(desc)>20000: raise ValueError('invalid')
    if kind=='tasks':
        due=iso_date(request.form.get('due_date',''),True)
        completed=request.form.get('completed',default=0,type=int)
        if completed not in (0,1): raise ValueError('invalid')
        return title,desc,due,completed
    event_date=iso_date(request.form.get('event_date','')); clock=request.form.get('event_time','')
    if clock:
        if not re.fullmatch(r'\d{2}:\d{2}',clock): raise ValueError('invalid_time')
        time.fromisoformat(clock)
    return title,desc,event_date,clock or None


def catalog_write(kind,item_id=None,delete=False):
    if item_id is not None and not valid_id(item_id): return fail('not_found',404)
    columns={'tasks':('title','description','due_date','completed'),'calendar_events':('title','description','event_date','event_time')}[kind]
    try: values=fields(kind) if not delete else ()
    except (ValueError,OverflowError): return fail()
    with closing(connect_db()) as c,c:
        if delete: cur=c.execute(f'DELETE FROM {kind} WHERE id=?',(item_id,))
        elif item_id is None:
            cur=c.execute(f'INSERT INTO {kind} ({",".join(columns)},created_at,updated_at) VALUES (?,?,?,?,?,?)',(*values,now_text(),now_text()))
        else:
            cur=c.execute(f'UPDATE {kind} SET '+','.join(k+'=?' for k in columns)+',updated_at=? WHERE id=?',(*values,now_text(),item_id))
        if not cur.rowcount: return fail('not_found',404)
        item_id=cur.lastrowid if item_id is None else item_id
    return jsonify(ok=True,id=item_id),(201 if not delete and request.path.endswith('/create') else 200)


@app.get('/api/tasks')
def tasks():
    with closing(connect_db()) as c:
        c.row_factory=sqlite3.Row
        return jsonify(ok=True,items=[dict(r) for r in c.execute('SELECT * FROM tasks ORDER BY completed, due_date IS NULL, due_date, id DESC')])


@app.post('/api/tasks/create')
def task_create(): return catalog_write('tasks')
@app.post('/api/tasks/<int:item_id>/update')
def task_update(item_id): return catalog_write('tasks',item_id)
@app.post('/api/tasks/<int:item_id>/delete')
def task_delete(item_id): return catalog_write('tasks',item_id,True)
@app.post('/api/tasks/<int:item_id>/complete')
def task_complete(item_id):
    value=request.form.get('completed',type=int)
    if value not in (0,1): return fail()
    if not valid_id(item_id): return fail('not_found',404)
    with closing(connect_db()) as c,c:
        if not c.execute('UPDATE tasks SET completed=?,updated_at=? WHERE id=?',(value,now_text(),item_id)).rowcount: return fail('not_found',404)
    return jsonify(ok=True)


@app.get('/api/calendar')
def calendar():
    month=request.args.get('month',jst_today().strftime('%Y-%m'))
    try:
        first=iso_date(month+'-01')
        if len(month)!=7: raise ValueError()
    except ValueError: return fail()
    with closing(connect_db()) as c:
        c.row_factory=sqlite3.Row
        events=[dict(r) for r in c.execute('SELECT * FROM calendar_events WHERE substr(event_date,1,7)=? ORDER BY event_date,event_time,id',(month,))]
        due=[dict(r) for r in c.execute('SELECT * FROM tasks WHERE substr(due_date,1,7)=? ORDER BY due_date,id',(month,))]
    return jsonify(ok=True,month=month,events=events,tasks=due)


@app.post('/api/calendar/create')
def event_create(): return catalog_write('calendar_events')
@app.post('/api/calendar/<int:item_id>/update')
def event_update(item_id): return catalog_write('calendar_events',item_id)
@app.post('/api/calendar/<int:item_id>/delete')
def event_delete(item_id): return catalog_write('calendar_events',item_id,True)

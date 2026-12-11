package jp.ultimate.notepad;

import android.app.Activity;
import android.os.Bundle;
import android.widget.*;
import android.view.View;
import android.text.InputType;
import org.json.*;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;

public class MainActivity extends Activity {
 private final ExecutorService worker=Executors.newSingleThreadExecutor();
 private final CookieManager cookies=new CookieManager(null,CookiePolicy.ACCEPT_ORIGINAL_SERVER);
 private LinearLayout root,content; private TextView status; private String base="",csrf="",revision="";
 private EditText title,body; private long noteId=0; private int page=1; private boolean busy=false;
 private interface Job { void run() throws Exception; }
 @Override public void onCreate(Bundle b){super.onCreate(b);root=new LinearLayout(this);root.setOrientation(1);root.setPadding(24,48,24,24);setContentView(root);status=new TextView(this);root.addView(status);content=new LinearLayout(this);content.setOrientation(1);root.addView(content,new LinearLayout.LayoutParams(-1,0,1));login();}
 private EditText input(String hint){EditText e=new EditText(this);e.setHint(hint);content.addView(e);return e;}
 private void button(String name,Runnable fn){Button b=new Button(this);b.setText(name);b.setOnClickListener(v->{if(!busy)fn.run();});content.addView(b);}
 private void runJob(Job job){if(busy)return;busy=true;status.setText("通信中…");worker.execute(()->{try{job.run();runOnUiThread(()->status.setText("完了"));}catch(Exception e){runOnUiThread(()->status.setText("エラー: "+e.getMessage()));}finally{runOnUiThread(()->busy=false);}});}
 private JSONObject request(String path,Map<String,String> form)throws Exception{
  URI uri=URI.create(base+path);HttpURLConnection c=(HttpURLConnection)uri.toURL().openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(15000);c.setReadTimeout(15000);
  for(Map.Entry<String,List<String>> h:cookies.get(uri,Collections.emptyMap()).entrySet())for(String v:h.getValue())c.addRequestProperty(h.getKey(),v);
  try{
   if(form!=null){c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/x-www-form-urlencoded");c.setRequestProperty("X-CSRF-Token",csrf);StringJoiner q=new StringJoiner("&");for(Map.Entry<String,String> e:form.entrySet())q.add(URLEncoder.encode(e.getKey(),"UTF-8")+"="+URLEncoder.encode(e.getValue(),"UTF-8"));try(OutputStream o=c.getOutputStream()){o.write(q.toString().getBytes(StandardCharsets.UTF_8));}}
   int code=c.getResponseCode();cookies.put(uri,c.getHeaderFields());if(code<200||code>=300)throw new IOException(code==409?"別の端末で変更されました。本文をコピーしてから一覧を開き直してください。":"HTTP "+code);
   try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){out.write(buf,0,n);if(out.size()>10000000)throw new IOException("応答が大きすぎます");}return new JSONObject(out.toString("UTF-8"));}
  }finally{c.disconnect();}
 }
 private void login(){content.removeAllViews();EditText server=input("https:// サーバーURL"),user=input("ユーザー名"),pass=input("パスワード");pass.setInputType(129);
 button("ログイン",()->{String url=server.getText().toString().trim(),u=user.getText().toString(),p=pass.getText().toString();try{URI x=URI.create(url);if(!"https".equals(x.getScheme())||x.getHost()==null||x.getRawUserInfo()!=null||x.getQuery()!=null||x.getFragment()!=null||!(x.getPath().isEmpty()||x.getPath().equals("/")))throw new Exception();}catch(Exception e){status.setText("HTTPSのサーバーURLを入力してください");return;}base=url.replaceAll("/+$","");runJob(()->{cookies.getCookieStore().removeAll();csrf=request("/api/v1/session",null).getString("csrf_token");csrf=request("/api/v1/session",new HashMap<String,String>(){{put("username",u);put("password",p);}}).getString("csrf_token");page=1;loadList();});});}
 private void loadList()throws Exception{JSONObject r=request("/api/v1/notes?page="+page,null);JSONArray rows=r.getJSONArray("notes");runOnUiThread(()->{content.removeAllViews();button("新規メモ",()->editor(0,"","",""));button("ログアウト",()->runJob(()->{request("/api/v1/logout",Collections.emptyMap());cookies.getCookieStore().removeAll();csrf="";runOnUiThread(this::login);}));if(page>1)button("前のページ",()->runJob(()->{page--;loadList();}));if(r.optBoolean("has_more"))button("次のページ",()->runJob(()->{page++;loadList();}));ListView list=new ListView(this);ArrayList<String> names=new ArrayList<>();ArrayList<Long> ids=new ArrayList<>();for(int i=0;i<rows.length();i++){JSONObject row=rows.optJSONObject(i);names.add(row.optString("title"));ids.add(row.optLong("id"));}list.setAdapter(new ArrayAdapter<>(this,android.R.layout.simple_list_item_1,names));list.setOnItemClickListener((a,v,pos,id)->{if(!busy)runJob(()->{JSONObject n=request("/api/v1/notes/"+ids.get(pos),null);JSONObject note=n.getJSONObject("note");runOnUiThread(()->editor(ids.get(pos),note.optString("title"),note.optString("content"),n.optString("revision")));});});content.addView(list,new LinearLayout.LayoutParams(-1,0,1));});}
 private void editor(long id,String t,String text,String rev){noteId=id;revision=rev;content.removeAllViews();title=input("タイトル");title.setText(t);body=new EditText(this);body.setGravity(48);body.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_MULTI_LINE);body.setText(text);content.addView(body,new LinearLayout.LayoutParams(-1,0,1));button("保存",()->{String a=title.getText().toString(),b=body.getText().toString();runJob(()->{Map<String,String> f=new HashMap<>();f.put("title",a);f.put("content",b);if(noteId!=0)f.put("if_revision",revision);JSONObject r=request(noteId==0?"/api/v1/notes":"/api/v1/notes/"+noteId,f);noteId=r.getLong("id");revision=r.getString("revision");});});button("一覧へ（未保存の変更は破棄）",()->new android.app.AlertDialog.Builder(this).setMessage("一覧に戻りますか？未保存の変更は失われます。").setNegativeButton("キャンセル",null).setPositiveButton("戻る",(d,w)->runJob(this::loadList)).show());}
 @Override protected void onDestroy(){worker.shutdownNow();super.onDestroy();}
}

(() => {
  const $ = (q) => document.querySelector(q),
    body = document.body,
    cls = body.classList,
    txt = (j, e) => (en ? e : j);
  let en = document.documentElement.lang === 'en',
    scene = 'photo',
    pic = null,
    noticeTimer;
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tokyo',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  });
  const dates = ['ja-JP', 'en-US'].map(
    (lang) =>
      new Intl.DateTimeFormat(lang, {
        timeZone: 'Asia/Tokyo',
        month: 'long',
        day: 'numeric',
        weekday: 'long',
      }),
  );
  function tick() {
    const now = new Date(),
      t = clock.format(now),
      d = dates[+en].format(now).replace(/日([日月火水木金土]曜日)$/, '日　$1');
    if ($('#time').textContent !== t) {
      const [hours, minutes] = t.split(':');
      $('#time span:first-child').textContent = hours;
      $('#time span:last-child').textContent = minutes;
      $('#time').dateTime = t;
      $('#time').setAttribute('aria-label', t);
    }
    if ($('#date').textContent !== d) $('#date').textContent = d;
    $('#dial').title = txt('日本標準時', 'Japan Standard Time') + ' (JST)';
  }
  function note(t) {
    clearTimeout(noticeTimer);
    $('#notice').textContent = t;
    noticeTimer = setTimeout(() => ($('#notice').textContent = ''), 3400);
  }
  const label = (id, l) => {
    const b = $(id);
    b.title = l;
    b.setAttribute('aria-label', l);
  };
  function ui() {
    document.documentElement.lang = en ? 'en' : 'ja';
    document.title = 'UltimateNotePad · ' + txt('ログイン', 'Sign in');
    document.querySelectorAll('[data-en]').forEach((x) => {
      x.dataset.ja ??= x.textContent;
      x.textContent = x.dataset[en ? 'en' : 'ja'];
    });
    $('#lang span').textContent = txt('日本語', 'English');
    label('#lang', txt('Switch to English', '日本語に切り替える'));
    if ($('#username')) $('#username').placeholder = txt('ユーザー名を入力', 'Enter username');
    if ($('#password')) $('#password').placeholder = txt('パスワードを入力', 'Enter password');
    const show = $('#password')?.type === 'text',
      light = document.documentElement.dataset.theme === 'light',
      clean = cls.contains('clean');
    $('#theme').innerHTML = light
      ? '<svg aria-hidden="true" class="lucide lucide-moon" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" /> </svg>'
      : '<svg aria-hidden="true" class="lucide lucide-sun" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <circle cx="12" cy="12" r="4" /> <path d="M12 2v2" /> <path d="M12 20v2" /> <path d="m4.93 4.93 1.41 1.41" /> <path d="m17.66 17.66 1.41 1.41" /> <path d="M2 12h2" /> <path d="M20 12h2" /> <path d="m6.34 17.66-1.41 1.41" /> <path d="m19.07 4.93-1.41 1.41" /> </svg>';
    label('#theme', light ? txt('ダークモード', 'Dark mode') : txt('ライトモード', 'Light mode'));
    if ($('#eye')) {
      $('#eye').innerHTML = show
        ? '<svg aria-hidden="true" class="lucide lucide-eye-off" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.8 10.8 0 0 1-1.444 2.49" /> <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" /> <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" /> <path d="m2 2 20 20" /> </svg>'
        : '<svg aria-hidden="true" class="lucide lucide-eye" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" /> <circle cx="12" cy="12" r="3" /> </svg>';
      label(
        '#eye',
        show ? txt('パスワードを隠す', 'Hide password') : txt('パスワードを表示', 'Show password'),
      );
    }
    $('#full').innerHTML = document.fullscreenElement
      ? '<svg aria-hidden="true" class="lucide lucide-minimize" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <path d="M8 3v3a2 2 0 0 1-2 2H3" /> <path d="M21 8h-3a2 2 0 0 1-2-2V3" /> <path d="M3 16h3a2 2 0 0 1 2 2v3" /> <path d="M16 21v-3a2 2 0 0 1 2-2h3" /> </svg>'
      : '<svg aria-hidden="true" class="lucide lucide-maximize" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <path d="M8 3H5a2 2 0 0 0-2 2v3" /> <path d="M21 8V5a2 2 0 0 0-2-2h-3" /> <path d="M3 16v3a2 2 0 0 0 2 2h3" /> <path d="M16 21h3a2 2 0 0 0 2-2v-3" /> </svg>';
    label(
      '#full',
      document.fullscreenElement
        ? txt('全画面表示を終了', 'Exit full screen')
        : txt('全画面表示', 'Full screen'),
    );
    $('#focus').innerHTML = clean
      ? '<svg aria-hidden="true" class="lucide lucide-log-in" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <path d="m10 17 5-5-5-5" /> <path d="M15 12H3" /> <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" /> </svg>' +
        txt('ログイン画面に戻る', 'Back to sign in')
      : '<svg aria-hidden="true" class="lucide lucide-clock-3" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <circle cx="12" cy="12" r="10" /> <path d="M12 6v6h4" /> </svg>' +
        txt('時計のみ表示', 'Clock only');
    $('#scene span').textContent =
      scene === 'local'
        ? txt('自分の画像', 'Custom picture')
        : $('[data-s="' + scene + '"] span:last-child').textContent;
    $('#scene').title = txt('壁紙を変更', 'Change wallpaper');
    document
      .querySelectorAll('[data-s]')
      .forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.s === scene)));
    tick();
  }
  function pick(on) {
    $('#picker').hidden = !on;
    $('#scene').setAttribute('aria-expanded', String(on));
    if (on) $('[data-s]').focus();
  }
  function change(name) {
    scene = name;
    body.dataset.scene = name;
    cls.remove('ink', 'mono');
    if (name === 'mono' || name === 'ink') cls.add(name);
    $('.scenic').style.backgroundImage = pic && name === 'local' ? 'url(' + pic + ')' : '';
    pick(false);
    $('#scene').focus();
    ui();
  }
  function savePreference(key, value) {
    try {
      const existing = JSON.parse(localStorage.getItem('unp.preferences.v1') || '{}');
      localStorage.setItem('unp.preferences.v1', JSON.stringify({ ...existing, [key]: value }));
    } catch {
      note(
        txt('このブラウザに設定を保存できません。', 'Settings cannot be saved in this browser.'),
      );
    }
  }
  $('#lang').onclick = () => {
    en = !en;
    savePreference('language', en ? 'en' : 'ja');
    ui();
  };
  $('#theme').onclick = () => {
    const root = document.documentElement;
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    root.dataset.userTheme = 'true';
    savePreference('theme', root.dataset.theme);
    ui();
  };
  new MutationObserver(ui).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  $('#full').onclick = async () => {
    try {
      document.fullscreenElement
        ? await document.exitFullscreen()
        : await document.documentElement.requestFullscreen();
    } catch {
      note(txt('全画面表示には F11 をお試しください。', 'Try F11 for full screen.'));
    }
  };
  document.onfullscreenchange = ui;
  if ($('#eye'))
    $('#eye').onclick = () => {
      $('#password').type = $('#password').type === 'text' ? 'password' : 'text';
      ui();
    };
  // Native form submission keeps normal Flask authentication and CSRF checks.
  $('form')?.addEventListener('submit', () => {
    $('#enter').disabled = true;
  });
  window.addEventListener('pageshow', () => {
    if ($('#enter')) $('#enter').disabled = false;
  });
  $('#focus').onclick = () => {
    pick(false);
    cls.toggle('clean');
    if (cls.contains('clean') && $('#password')) $('#password').type = 'password';
    ui();
  };
  $('#scene').onclick = () => pick($('#picker').hidden);
  document.querySelectorAll('[data-s]').forEach((b) => {
    b.onclick = () => change(b.dataset.s);
  });
  // A personal wallpaper stays in this tab. No file input is in the login form.
  $('#local').onclick = () => $('#file').click();
  $('#file').onchange = () => {
    const f = $('#file').files[0];
    if (!f) return;
    $('#file').value = '';
    const fail = () =>
      note(
        txt(
          '10 MB以下のPNG・JPEG・WebPを選んでください。',
          'Choose a PNG, JPEG or WebP up to 10 MB.',
        ),
      );
    if (f.size > 10 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(f.type))
      return fail();
    const reader = new FileReader();
    reader.onerror = fail;
    reader.onload = () => {
      const im = new Image();
      im.onerror = fail;
      im.onload = () => {
        pic = reader.result;
        change('local');
      };
      im.src = reader.result;
    };
    reader.readAsDataURL(f);
  };
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#scene,#picker')) pick(false);
  });
  document.onkeydown = (e) => {
    if (e.key === 'Escape') {
      if (!$('#picker').hidden) {
        pick(false);
        $('#scene').focus();
      } else if (cls.contains('clean')) $('#focus').click();
    }
  };
  if (!document.fullscreenEnabled) $('#full').hidden = true;
  ui();
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', tick);
})();

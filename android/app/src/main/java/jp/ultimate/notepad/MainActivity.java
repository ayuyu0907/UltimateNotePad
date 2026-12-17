package jp.ultimate.notepad;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.view.*;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.*;
import java.util.concurrent.*;
import org.json.JSONObject;

/** The WebView renders only packaged assets. All network I/O is performed by Api. */
public final class MainActivity extends Activity {
    private static final String ROOT="https://appassets.androidplatform.net/";
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final Api api=new Api();
    private WebView view;
    private FrameLayout frame;

    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        frame=new FrameLayout(this);
        view=new WebView(this);
        view.setSaveEnabled(false);
        frame.addView(view, new FrameLayout.LayoutParams(-1,-1));
        setContentView(frame);
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets pad=insets.getInsets(WindowInsets.Type.systemBars()|
                    WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(pad.left,pad.top,pad.right,pad.bottom);
                return WindowInsets.CONSUMED;
            });
            frame.requestApplyInsets();
        }
        applyTheme(false);
        WebSettings settings=view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        view.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req){
                String url=req.getUrl().toString();
                if(url.startsWith(ROOT)&&req.getMethod().equals("GET")){
                    String path=url.substring(ROOT.length());
                    if(path.matches("[a-zA-Z0-9_-]+[.](html|js|mjs|css|svg|webp)")){
                        String type=path.endsWith(".html")?"text/html":path.endsWith(".css")?"text/css":
                            path.endsWith(".svg")?"image/svg+xml":path.endsWith(".webp")?"image/webp":"text/javascript";
                        try{return new WebResourceResponse(type,type.endsWith("webp")?null:"UTF-8",getAssets().open(path));}
                        catch(IOException ignored){}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Blocked",null,new ByteArrayInputStream(new byte[0]));
            }
        });
        view.addJavascriptInterface(new NativeActions(),"Device");
        view.loadUrl(ROOT+"index.html");
    }
    private void applyTheme(boolean dark){
        int bg=dark?Color.rgb(20,20,20):Color.WHITE;
        frame.setBackgroundColor(bg);
        view.setBackgroundColor(bg);
        getWindow().setNavigationBarColor(bg);
        getWindow().setStatusBarColor(bg);
        if(Build.VERSION.SDK_INT>=30 && getWindow().getInsetsController()!=null){
            int light=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            getWindow().getInsetsController().setSystemBarsAppearance(dark?0:light,light);
        }else getWindow().getDecorView().setSystemUiVisibility(dark?0:
                View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
    }
    private void js(String code){
        runOnUiThread(()->{if(!isDestroyed()&&!isFinishing())view.evaluateJavascript(code,null);});
    }
    final class NativeActions {
        @JavascriptInterface public void request(int key,String route,String form){
            if(worker.isShutdown())return;
            worker.execute(()->{
                JSONObject result;
                try{result=api.call(route,form.isEmpty()?null:new JSONObject(form));}
                catch(Exception e){result=Api.error("invalid");}
                String json=result.toString();
                for(int pos=0;pos<json.length();){
                    int end=Math.min(pos+64000,json.length());
                    if(Character.isHighSurrogate(json.charAt(end-1)))end--;
                    String chunk=JSONObject.quote(json.substring(pos,end)).replace("\u2028","\\u2028").replace("\u2029","\\u2029");
                    js("window.reply("+key+","+chunk+","+(end==json.length())+")");
                    pos=end;
                }
            });
        }
        @JavascriptInterface public void theme(boolean dark){runOnUiThread(()->applyTheme(dark));}
        @JavascriptInterface public void background(){runOnUiThread(()->moveTaskToBack(true));}
        @JavascriptInterface public void releases(){
            runOnUiThread(()->{
                try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://github.com/ayuyu0907/UltimateNotePad/releases")));}
                catch(android.content.ActivityNotFoundException ex){Toast.makeText(MainActivity.this,"ブラウザが見つかりません",Toast.LENGTH_SHORT).show();}
            });
        }
    }
    @Override public void onBackPressed(){js("if(window.goBack)window.goBack();else Device.background()");}
    @Override protected void onResume(){super.onResume();js("window.resumeApp && window.resumeApp()");}
    @Override protected void onPause(){js("window.pauseApp && window.pauseApp()");super.onPause();}
    @Override protected void onDestroy(){
        worker.shutdownNow();
        frame.removeView(view);
        view.removeJavascriptInterface("Device");
        view.destroy();
        super.onDestroy();
    }
}

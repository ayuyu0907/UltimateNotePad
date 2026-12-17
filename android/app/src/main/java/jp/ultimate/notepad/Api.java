package jp.ultimate.notepad;

import org.json.JSONObject;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.Pattern;

/** One account per Activity. Access only from its single worker thread. */
final class Api {
    private final CookieManager jar = new CookieManager(null, CookiePolicy.ACCEPT_ORIGINAL_SERVER);
    private String origin, csrf;
    private static final Pattern READ = Pattern.compile(
        "/(account|notes/[1-9][0-9]*|tasks|calendar[?]month=[0-9]{4}-[0-9]{2}|workspace[?]page=[0-9]+)");
    private static final Pattern WRITE = Pattern.compile(
        "/(notes(/[1-9][0-9]*(/(favorite|pin|delete))?)?|tasks/(create|[1-9][0-9]*/(update|delete|complete))|calendar/(create|[1-9][0-9]*/(update|delete))|logout)");

    static JSONObject error(String reason) {
        try {return new JSONObject().put("ok",false).put("error",reason);}
        catch(Exception impossible){throw new AssertionError(impossible);}
    }
    private void clear(){
        jar.getCookieStore().removeAll();
        origin = csrf = null;
    }
    JSONObject call(String path, JSONObject data) {
        try {
            if (path.equals("login")) {
                clear();
                URI host = new URI(data.getString("host").trim());
                if (!"https".equalsIgnoreCase(host.getScheme()) || host.getHost()==null ||
                    host.getUserInfo()!=null || host.getQuery()!=null || host.getFragment()!=null ||
                    !host.getRawPath().matches("/?") || host.getPort()>65535) return error("host");
                origin = "https://" + host.getRawAuthority().toLowerCase(Locale.ROOT);
                JSONObject session = exchange("/session",null);
                if(!session.optBoolean("ok")) return session;
                csrf = session.getString("csrf_token");
                JSONObject result = exchange("/session",new JSONObject()
                    .put("username",data.getString("username")).put("password",data.getString("password")));
                if(!result.optBoolean("ok")){ clear(); return result; }
                csrf = result.getString("csrf_token");
                return new JSONObject().put("ok",true).put("host",origin).put("username",result.getString("username"));
            }
            if (csrf == null) return error("auth_required");
            if (!(data==null ? READ : WRITE).matcher(path).matches()) return error("invalid");
            JSONObject result = exchange(path,data);
            if (path.equals("/logout") && result.optBoolean("ok")) clear();
            return result;
        } catch (URISyntaxException e){return error("host");}
          catch (javax.net.ssl.SSLException e){return error("tls");}
          catch (IOException e){return error("network");}
          catch (Exception e){return error("response");}
    }
    private JSONObject exchange(String path, JSONObject data) throws Exception {
        URI uri = URI.create(origin+"/api/v1"+path);
        HttpURLConnection c = (HttpURLConnection)uri.toURL().openConnection();
        try {
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(12000);
            c.setReadTimeout(20000);
            c.setRequestProperty("Accept","application/json");
            for(Map.Entry<String,List<String>> h:jar.get(uri,Collections.emptyMap()).entrySet())
                for(String v:h.getValue()) c.addRequestProperty(h.getKey(),v);
            if(data!=null){
                StringJoiner q=new StringJoiner("&");
                for(Iterator<String> it=data.keys();it.hasNext();){
                    String k=it.next();
                    q.add(URLEncoder.encode(k,"UTF-8")+"="+URLEncoder.encode(data.getString(k),"UTF-8"));
                }
                byte[] form=q.toString().getBytes(StandardCharsets.UTF_8);
                c.setRequestMethod("POST");
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(form.length);
                c.setRequestProperty("Content-Type","application/x-www-form-urlencoded");
                c.setRequestProperty("X-CSRF-Token",csrf);
                try(OutputStream out=c.getOutputStream()){out.write(form);}
            }
            int status=c.getResponseCode();
            if(status>=300 && status<400)return error("redirect");
            jar.put(uri,c.getHeaderFields());
            if(status==413)return error("size");
            if(status==409)return error("conflict");
            if(status==404)return error("not_found");
            if(status==429)return error("rate_limit");
            if(status==401)return error(path.equals("/session")?"invalid_credentials":"auth_required");
            if(status==403)return error("csrf");
            if(status>=500)return error("server");
            if(status>=400)return error("invalid");
            try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] buf=new byte[8192];
                int n;
                while((n=in.read(buf))!=-1){
                    if(out.size()+n>24*1024*1024)return error("size");
                    out.write(buf,0,n);
                }
                JSONObject obj=new JSONObject(out.toString("UTF-8"));
                return obj.has("ok")?obj:error("response");
            }
        } finally {c.disconnect();}
    }
}

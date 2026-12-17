package jp.ultimate.notepad;
import java.io.*;
import org.json.JSONObject;

/** Host integration test only. Runs Api against the temporary TLS server. */
public class Bridge {
 public static void main(String[] args) throws Exception {
    Api api=new Api();
    BufferedReader reader = new BufferedReader(new InputStreamReader(System.in,"UTF-8"));
    String line;
    while((line=reader.readLine())!=null){
       JSONObject msg=new JSONObject(line);
       String form=msg.getString("form");
       System.out.println(api.call(msg.getString("path"),form.isEmpty()?null:new JSONObject(form)));
    }
 }
}

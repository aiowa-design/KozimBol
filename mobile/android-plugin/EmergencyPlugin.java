package kz.nada.kozimbol;

import android.Manifest;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.telephony.SmsManager;

import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;

/**
 * Шұғыл байланыс: адамның қатысуынсыз қоңырау шалу және SMS жіберу (тек Android).
 * Құлау анықталып, 30 секунд жауап болмаса, KozimBol сенімді адамға осы арқылы хабарласады.
 */
@CapacitorPlugin(
    name = "Emergency",
    permissions = {
        @Permission(alias = "phone", strings = { Manifest.permission.CALL_PHONE }),
        @Permission(alias = "sms", strings = { Manifest.permission.SEND_SMS })
    }
)
public class EmergencyPlugin extends Plugin {

    private static boolean validNumber(String n) {
        return n != null && n.matches("\\+?[0-9]{3,15}");
    }

    @PluginMethod
    public void call(PluginCall call) {
        if (getPermissionState("phone") != PermissionState.GRANTED) {
            requestPermissionForAlias("phone", call, "callAfterPermission");
            return;
        }
        doCall(call);
    }

    @PermissionCallback
    private void callAfterPermission(PluginCall call) {
        if (getPermissionState("phone") == PermissionState.GRANTED) doCall(call);
        else call.reject("permission denied");
    }

    private void doCall(PluginCall call) {
        String number = call.getString("number");
        if (!validNumber(number)) { call.reject("bad number"); return; }
        Intent intent = new Intent(Intent.ACTION_CALL, Uri.parse("tel:" + number));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void sms(PluginCall call) {
        if (getPermissionState("sms") != PermissionState.GRANTED) {
            requestPermissionForAlias("sms", call, "smsAfterPermission");
            return;
        }
        doSms(call);
    }

    @PermissionCallback
    private void smsAfterPermission(PluginCall call) {
        if (getPermissionState("sms") == PermissionState.GRANTED) doSms(call);
        else call.reject("permission denied");
    }

    private void doSms(PluginCall call) {
        String number = call.getString("number");
        String text = call.getString("text", "");
        if (!validNumber(number) || text.isEmpty() || text.length() > 600) { call.reject("bad request"); return; }
        try {
            SmsManager sms = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                ? getContext().getSystemService(SmsManager.class)
                : SmsManager.getDefault();
            ArrayList<String> parts = sms.divideMessage(text);
            sms.sendMultipartTextMessage(number, null, parts, null, null);
            call.resolve();
        } catch (Exception e) {
            call.reject("sms failed", e);
        }
    }
}

package kz.nada.kozimbol;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Шұғыл байланыс плагинін тіркейміз (қоңырау және SMS).
        registerPlugin(EmergencyPlugin.class);
        super.onCreate(savedInstanceState);
    }
}

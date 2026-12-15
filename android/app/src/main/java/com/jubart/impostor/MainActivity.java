package com.jubart.impostor;

import android.os.Bundle;
import android.view.WindowManager;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Plugin do próprio app (sem pacote de fora): segura a sala viva quando a tela apaga.
        registerPlugin(SalaAcordadaPlugin.class);
        // Idade pela Google Play: decide se as palavras de bebida entram no tema Festa.
        registerPlugin(IdadePlayPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // A tela fica acesa enquanto o jogo está aberto: a roda passa minutos sem tocar no celular.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }
}

package com.jubart.impostor;

import android.content.Context;
import android.os.PowerManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Mantém o jogo vivo por alguns minutos quando a tela apaga no meio de uma sala.
 *
 * Com a tela apagada o Android põe o processador pra dormir e a conexão da sala cai:
 * pra roda, o anfitrião "some". Enquanto o app diz que há uma sala aberta (ligar()),
 * cada vez que a tela apaga ou o app vai pro fundo seguramos o processador acordado
 * por até MAX_MS. Quando a tela volta, soltamos na hora. Não acende a tela, não mostra
 * notificação e não precisa de permissão que o usuário tenha que aceitar.
 */
@CapacitorPlugin(name = "SalaAcordada")
public class SalaAcordadaPlugin extends Plugin {

    // Tempo máximo por vez que a tela apaga: cobre a rodada de dicas sem gastar bateria à toa.
    private static final long MAX_MS = 10 * 60 * 1000L;

    private volatile boolean salaAberta = false;
    private PowerManager.WakeLock trava;

    @PluginMethod
    public void ligar(PluginCall call) {
        salaAberta = true;
        call.resolve();
    }

    @PluginMethod
    public void desligar(PluginCall call) {
        salaAberta = false;
        soltar();
        call.resolve();
    }

    @Override
    protected synchronized void handleOnStop() {
        if (!salaAberta) return;
        try {
            if (trava == null) {
                PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
                if (pm == null) return;
                trava = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "migue:sala");
                trava.setReferenceCounted(false);
            }
            trava.acquire(MAX_MS);
        } catch (RuntimeException e) {
            // Sem a trava o jogo segue igual; só pode cair mais cedo com a tela apagada.
        }
    }

    @Override
    protected void handleOnStart() {
        soltar();
    }

    @Override
    protected void handleOnDestroy() {
        soltar();
    }

    private synchronized void soltar() {
        try {
            if (trava != null && trava.isHeld()) trava.release();
        } catch (RuntimeException e) {
            // Já tinha sido solta (tempo acabou).
        }
    }
}

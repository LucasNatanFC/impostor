package com.jubart.impostor;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.agesignals.AgeSignalsAccessRequest;
import com.google.android.play.agesignals.AgeSignalsManager;
import com.google.android.play.agesignals.AgeSignalsManagerFactory;
import com.google.android.play.agesignals.AgeSignalsRequest;
import com.google.android.play.agesignals.model.AgeSignalsStatus;

/**
 * Faixa de idade que a Google Play informa (API Play Age Signals).
 *
 * O jogo só usa isso pra decidir se as palavras de bebida entram no tema Festa: precisa ser 18 ou mais.
 * A resposta não sai do celular e não é gravada. Sem resposta da Play, ou com erro, o app trata como menor.
 * Devolve { status: "shared" | "not_shared" | "verification_required" | "erro", ageLower, ageUpper }.
 */
@CapacitorPlugin(name = "IdadePlay")
public class IdadePlayPlugin extends Plugin {

    @PluginMethod
    public void consultar(PluginCall call) {
        try {
            AgeSignalsManager manager = AgeSignalsManagerFactory.create(getContext().getApplicationContext());
            AgeSignalsAccessRequest.Builder access = AgeSignalsAccessRequest.builder();
            if (getActivity() != null) access.setActivity(getActivity());
            manager.requestAgeSignalsAccess(access.build())
                .addOnSuccessListener(accessResult -> {
                    Integer status = accessResult.ageSignalsStatus();
                    if (status == null || status != AgeSignalsStatus.SHARED) {
                        JSObject out = new JSObject();
                        out.put("status", status != null && status == AgeSignalsStatus.VERIFICATION_REQUIRED ? "verification_required" : "not_shared");
                        call.resolve(out);
                        return;
                    }
                    manager.checkAgeSignals(AgeSignalsRequest.builder().build())
                        .addOnSuccessListener(result -> {
                            JSObject out = new JSObject();
                            out.put("status", "shared");
                            Integer lower = result.ageLower();
                            Integer upper = result.ageUpper();
                            if (lower != null) out.put("ageLower", lower.intValue());
                            if (upper != null) out.put("ageUpper", upper.intValue());
                            call.resolve(out);
                        })
                        .addOnFailureListener(e -> resolveErro(call));
                })
                .addOnFailureListener(e -> resolveErro(call));
        } catch (RuntimeException e) {
            resolveErro(call);
        }
    }

    private static void resolveErro(PluginCall call) {
        JSObject out = new JSObject();
        out.put("status", "erro");
        call.resolve(out);
    }
}

# Arquivos do domínio do convite

Estes dois arquivos fazem o QR code abrir o app quando ele está instalado, e o site quando não está. São modelos: ainda faltam três dados que só existem depois das contas nas lojas.

| Arquivo | Onde publicar | O que trocar |
|---|---|---|
| `assetlinks.json` | `https://<domínio>/.well-known/assetlinks.json` | a impressão digital SHA-256 da chave de assinatura (Play Console → Integridade do app → Assinatura de apps) |
| `apple-app-site-association` | `https://<domínio>/.well-known/apple-app-site-association`, sem extensão, como `application/json` | `TEAMID` pelo Team ID da conta Apple Developer |

Os dois ficam na raiz do domínio. Desde 15/12/2026 o convite e a política estão no Firebase Hosting (`https://migue-impostor.web.app/`), e `tools/build-site.mjs` copia esta pasta para `/.well-known/` do site. Enquanto o `assetlinks.json` tiver a impressão digital de exemplo, o QR abre o site, não o app.

Ao trocar o domínio, mude também:

- `SITE_URL` em `config.js`;
- o `<intent-filter android:autoVerify="true">` em `android/app/src/main/AndroidManifest.xml` (host e caminho);
- o caminho em `apple-app-site-association`, se o jogo sair da raiz do domínio;
- no Xcode, em Signing & Capabilities, adicione **Associated Domains** com `applinks:<domínio>`.

O `package_name` e o `appIDs` usam `com.jubart.impostor`, o identificador provisório do app. Ele não muda depois da primeira publicação.

import { createServer } from "node:http";

// A real loopback origin so Chromium can exercise the iframe's ordinary network rules.
createServer((_request, response) => {
  response.writeHead(200, { "Content-Type": "text/html" });
  response.end(`<!doctype html>
<style>body{margin:0} iframe{display:block;width:100vw;height:100vh;border:0}</style>
<iframe title="Binance"></iframe>
<script>
  const frame = document.querySelector("iframe");
  const origin = "http://127.0.0.1:4673";
  const channel = "mainsequence.binance-connectors";
  const uid = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const releases = {"18621":"11111111-1111-4111-8111-111111111111","18622":"22222222-2222-4222-8222-222222222222"};
  const send = (type,payload) => frame.contentWindow.postMessage({channel,version:1,type,payload},origin);
  window.identify = user => send("initialize", {theme:"light", themeId:"quartz-light",locale:"en",
      user:user ? {id:user,uid:user,user_uid:user} : null});
  window.addEventListener("message", event => {
    if (event.origin !== origin || event.source !== frame.contentWindow || event.data.channel !== channel) return;
    const {type,payload} = event.data;
    if(type === "ready") window.identify(uid);
    if(type !== "fastapi-credential-request") return;
    const port = Object.keys(releases).find(key=>releases[key] === payload.resourceReleaseUid);
    if(port) send("fastapi-credential-response", { requestId:payload.requestId,
      resourceReleaseUid:releases[port],rpcUrl:"http://127.0.0.1:"+port,token:"site-fixture",
      expiresAt:new Date(Date.now()+300000).toISOString() });
  });
  frame.src = origin + "/accounts";
</script>`);
}).listen(4674, "127.0.0.1");

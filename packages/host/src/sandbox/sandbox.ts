// Sandbox proxy, following examples/basic-host in modelcontextprotocol/ext-apps.
// This page is served from a different origin than the chat UI. It puts the
// untrusted app HTML in an inner iframe and relays messages between the two.
import {
  SANDBOX_PROXY_READY_METHOD,
  SANDBOX_RESOURCE_READY_METHOD,
} from "@modelcontextprotocol/ext-apps/app-bridge";

if (window.self === window.top) {
  throw new Error("This file is only to be used in an iframe sandbox.");
}
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(document.referrer)) {
  throw new Error(`Embedding page not allowed: "${document.referrer}"`);
}

const HOST_ORIGIN = new URL(document.referrer).origin;
const OWN_ORIGIN = window.location.origin;

// Self-test: reaching the host page from here must throw.
let isolated = false;
try {
  void window.top!.document;
} catch {
  isolated = true;
}
if (!isolated) throw new Error("The sandbox is not set up securely.");

const inner = document.createElement("iframe");
inner.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms");
document.body.appendChild(inner);

window.addEventListener("message", (event) => {
  if (event.source === window.parent) {
    if (event.origin !== HOST_ORIGIN) return;
    if (event.data?.method === SANDBOX_RESOURCE_READY_METHOD) {
      const doc = inner.contentDocument!;
      doc.open();
      doc.write(event.data.params.html);
      doc.close();
    } else {
      inner.contentWindow?.postMessage(event.data, "*");
    }
  } else if (event.source === inner.contentWindow) {
    if (event.origin !== OWN_ORIGIN) return;
    window.parent.postMessage(event.data, HOST_ORIGIN);
  }
});

window.parent.postMessage({ jsonrpc: "2.0", method: SANDBOX_PROXY_READY_METHOD, params: {} }, HOST_ORIGIN);

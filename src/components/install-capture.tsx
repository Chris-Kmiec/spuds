import { INSTALL_CHANGE_EVENT } from "@/lib/install";

/**
 * Goes in the root layout's <head>. Android's Chrome announces "this site can
 * be installed" once, soon after the first page loads, which is rarely the
 * page that shows our prompt and can be before React is ready. This keeps the
 * offer on `window` until someone taps "Add to home screen".
 */
export function InstallCapture() {
  const code = `(function(){function t(){window.dispatchEvent(new Event(${JSON.stringify(
    INSTALL_CHANGE_EVENT,
  )}))}window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__spudsInstall=e;t()});window.addEventListener("appinstalled",function(){window.__spudsInstall=null;t()})})();`;
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}

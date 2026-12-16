// The public page behind a connect link (/connect/<token>): what the link is for, the steps
// in Arabic and English, and a "Sign in with Google" button. After Google it shows the result.
// Server-rendered, so it works without a dashboard account or the dashboard's JavaScript.
import { Hono } from "hono";
import type { Env } from "../../platform/env";
import { findConnectLink } from "./invites.service";

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ENTITIES[ch] ?? ch);

const page = (body: string) => `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Connect your YouTube channel · Videos Factory</title>
<link rel="icon" href="/favicon.ico?v=2" sizes="48x48">
<link rel="icon" type="image/svg+xml" href="/favicon.svg?v=2" sizes="any">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font: 16px/1.65 system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif; color: #111; background: #faf8f2; }
  main { max-width: 640px; margin: 0 auto; padding: 40px 20px 72px; }
  .card { background: #fff; border-radius: 18px; padding: 28px 24px; box-shadow: inset 0 0 0 2px #111; }
  h1 { font-size: 26px; line-height: 1.25; margin: 0 0 6px; }
  h2 { font-size: 17px; margin: 26px 0 8px; }
  .en { direction: ltr; text-align: left; color: #555; font-size: 14.5px; }
  .tag { display: inline-block; background: #ffe07a; border-radius: 8px; padding: 2px 10px; font-weight: 700; }
  ol { padding-inline-start: 22px; margin: 8px 0; }
  li { margin: 6px 0; }
  .btn { display: inline-flex; align-items: center; gap: 10px; background: #111; color: #fff; text-decoration: none; font-weight: 700; font-size: 17px; padding: 14px 22px; border-radius: 12px; margin: 18px 0 6px; }
  .btn:hover { background: #333; }
  .ok { background: #e3f5ec; color: #145c3b; border-radius: 12px; padding: 14px 16px; margin: 0 0 18px; }
  .bad { background: #fbe7e4; color: #8a2a1e; border-radius: 12px; padding: 14px 16px; margin: 0 0 18px; }
  .muted { color: #666; font-size: 14px; }
  hr { border: 0; border-top: 2px solid #eee; margin: 24px 0; }
  a { color: #111; }
</style>
</head>
<body><main><div class="card">${body}</div>
<p class="muted" style="text-align:center;margin-top:18px"><a href="/privacy">Privacy policy</a> · <a href="/terms">Terms</a></p>
</main></body></html>`;

const dead = (ar: string, en: string) =>
  page(
    `<h1>الرابط ده مش شغال</h1><p>${ar}</p><p class="en" dir="ltr">${en}</p><p class="muted">اطلب رابط جديد من اللي بعتهولك. · Ask the person who sent it for a new link.</p>`,
  );

async function renderConnectPage(env: Env, token: string, url: URL): Promise<Response> {
  const html = (body: string, status = 200) =>
    new Response(body, {
      status,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer", "x-frame-options": "DENY" },
    });

  const link = await findConnectLink(env, token);
  if (!link) return html(dead("الرابط ده غلط أو اتنسخ ناقص.", "This link is not valid, or it was copied incompletely."), 404);
  if (link.revoked_at) return html(dead("الرابط ده اتلغى.", "This link was cancelled."), 410);
  if (Date.parse(link.expires_at) <= Date.now()) return html(dead("الرابط ده انتهت صلاحيته.", "This link has expired."), 410);

  const project = esc(link.project_name ?? "");
  const start = `/api/connect/${encodeURIComponent(token)}/start`;
  const connected = url.searchParams.get("connected");
  const channel = esc(url.searchParams.get("channel") ?? "");
  const error = url.searchParams.get("oauth_error");
  // Set by the callback when the channel connected but the analytics permission was unticked.
  const noStats = url.searchParams.get("warn") === "analytics";
  const expires = new Date(link.expires_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  const result = connected
    ? `<div class="ok"><strong>تمام! القناة <bdi>${channel}</bdi> اتربطت.</strong><br><span class="en" dir="ltr" style="color:inherit;display:block">Done: <bdi>${channel}</bdi> is connected. You can close this page.</span></div>
       ${noStats ? `<div class="bad"><strong>القناة اتربطت، بس صلاحية <em>"View YouTube Analytics reports"</em> ما اتعلّمش عليها</strong>، فمش هنقدر نشوف مدة المشاهدة ونسبة اللي اتفرج. دوس الزرار تحت تاني وعلّم على <strong>كل</strong> الصلاحيات.<br><span class="en" dir="ltr" style="color:inherit;display:block">Connected, but the <em>"View YouTube Analytics reports"</em> permission was unticked, so we cannot see watch time. Click the button below again and tick <strong>every</strong> box.</span></div>` : ""}
       <p>تقدر تقفل الصفحة دي. لو عندك قناة تانية عايز تربطها، دوس الزرار تاني واختار القناة التانية.</p>`
    : error
      ? `<div class="bad"><strong>الربط ما نجحش.</strong> <bdi>${esc(error)}</bdi><br><span class="en" dir="ltr" style="color:inherit;display:block">It did not connect. Try again below.</span></div>`
      : "";

  return html(
    page(`
    ${result}
    <h1>اربط قناتك على يوتيوب</h1>
    <p class="en" dir="ltr" style="margin-top:0">Connect your YouTube channel</p>
    <p>الرابط ده بيربط قناة يوتيوب بمشروع <span class="tag"><bdi>${project}</bdi></span> في Videos Factory، عشان الفيديوهات اللي بنوافق عليها تتنزل على القناة أوتوماتيك.</p>
    <p class="en" dir="ltr">This link connects a YouTube channel to the project <strong><bdi>${project}</bdi></strong> in Videos Factory, so the videos we approve are uploaded to it automatically.</p>

    <a class="btn" href="${start}">
      <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
      سجّل دخول بجوجل · Sign in with Google
    </a>

    <h2>الخطوات</h2>
    <ol>
      <li>دوس <strong>سجّل دخول بجوجل</strong> واختار حساب جوجل اللي عليه القناة.</li>
      <li>لو الحساب عليه أكتر من قناة، جوجل هيسألك تختار أنهي قناة: اختار القناة اللي عايز تربطها.</li>
      <li>ممكن يظهر تحذير <em>"Google hasn't verified this app"</em>: ده عادي لأن التطبيق بتاعنا داخلي. دوس <strong>Advanced</strong> وبعدين <strong>Go to Videos Factory</strong>.</li>
      <li>علّم على <strong>كل</strong> الصلاحيات ودوس <strong>Continue</strong>. من غير صلاحية الرفع مش هنقدر ننزّل الفيديوهات.</li>
      <li><strong>مهم:</strong> سيب صلاحية <em>"View YouTube Analytics reports"</em> متعلّم عليها. دي اللي بتورّينا مدة المشاهدة ونسبة اللي اتفرج من كل فيديو. <strong>مش محتاج تفعّل أي حاجة في حسابك</strong> ولا في Google Cloud: إحنا عاملين ده عندنا.</li>
      <li>هترجع للصفحة دي ومكتوب إن القناة اتربطت. خلاص كده!</li>
    </ol>

    <h2>إحنا بناخد صلاحية لإيه؟</h2>
    <ul>
      <li>رفع الفيديوهات اللي بنوافق عليها على القناة.</li>
      <li>قراية اسم القناة وأرقام الفيديوهات اللي نزلناها (مشاهدات، لايكات، مدة المشاهدة).</li>
    </ul>
    <p>دي بس الصلاحيات اللي بنطلبها، ومش بنشوف الباسورد بتاعك أبدًا. تقدر تشيل الصلاحية في أي وقت من <a href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">myaccount.google.com/permissions</a>.</p>

    <hr>
    <div class="en" dir="ltr">
      <h2 style="margin-top:0">Steps</h2>
      <ol>
        <li>Click <strong>Sign in with Google</strong> and choose the Google account that owns the channel.</li>
        <li>If the account has several channels, Google asks which one: pick the one to connect.</li>
        <li>You may see <em>"Google hasn't verified this app"</em>. That is expected for our internal app: click <strong>Advanced</strong>, then <strong>Go to Videos Factory</strong>.</li>
        <li>Tick <strong>every</strong> permission and click <strong>Continue</strong>. Without upload permission we cannot post videos.</li>
        <li><strong>Important:</strong> keep <em>"View YouTube Analytics reports"</em> ticked: it shows us watch time and how much of each video people watch. <strong>You do not need to enable anything</strong> in your account or in Google Cloud; that is done on our side.</li>
        <li>You come back here with a confirmation. That's it.</li>
      </ol>
      <p>We can upload the videos we approve and read the channel's name and the statistics of those videos. Those are the only permissions we ask for, and we never see your password. Remove access any time at <a href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">myaccount.google.com/permissions</a>.</p>
    </div>
    <p class="muted">صالح لحد ${esc(expires)} · Valid until ${esc(expires)}</p>
  `),
  );
}

/** Mounted at /connect by the Worker entry (outside /api: the page is public HTML). */
export const connectPageRoutes = new Hono<{ Bindings: Env }>();

connectPageRoutes.get("/:token", (c) => renderConnectPage(c.env, c.req.param("token"), new URL(c.req.url)));

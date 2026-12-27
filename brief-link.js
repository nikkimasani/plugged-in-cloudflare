(() => {
  const link = document.getElementById('myBriefLink');
  if (!link) return;
  const cloud = location.hostname.endsWith('.pages.dev') || location.hostname.endsWith('.workers.dev');
  link.href = (cloud ? 'https://nikkis-toolbox-cloudflare.pages.dev' : 'https://toolbox-nine-eta.vercel.app') + '/studio/?app=brief';
})();

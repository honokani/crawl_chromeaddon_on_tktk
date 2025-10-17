// TikTok Data Extractor - Background Service Worker
console.log('TikTok Data Extractor - Background service worker loaded');

// アイコンクリック時に新規タブで開く
chrome.action.onClicked.addListener(async (tab) => {
  // 現在のタブのURLを確認
  if (!tab.url?.includes('tiktok.com')) {
    console.warn('TikTok以外のページでクリックされました');
    return;
  }

  // 新規タブで extractor.html を開く（元のタブIDをパラメータで渡す）
  chrome.tabs.create({
    url: chrome.runtime.getURL('extractor.html') + '?sourceTab=' + tab.id
  });
});
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'extractData') {
    extractDataOnly()
      .then(data => sendResponse({ success: true, data }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === 'getVideoUrls') {
    const urls = getAllVideoUrls();
    sendResponse({ success: true, urls });
    return true;
  }
});

// ユーザーページから全動画URLを取得
function getAllVideoUrls() {
  const links = document.querySelectorAll('div[data-e2e="user-post-item"] a');
  return Array.from(links).map(link => link.href).filter(url => url.includes('/video/'));
}

// 個別動画のデータ取得
async function extractDataOnly() {
  const scriptTag = document.querySelector('#__UNIVERSAL_DATA_FOR_REHYDRATION__');
  if (!scriptTag) throw new Error('データが見つかりません');

  const jsonData = JSON.parse(scriptTag.textContent);
  const itemInfo = jsonData['__DEFAULT_SCOPE__']?.['webapp.video-detail']?.itemInfo?.itemStruct;
  if (!itemInfo) throw new Error('動画データが見つかりません');

  const url = window.location.href;
  const m = url.match(/\/video\/(\d+)/);
  if (!m) throw new Error('動画IDを取得できません');
  const file_id = m[1];

  const musicInfo = itemInfo.music || {};

  return {
    file_id,
    url,
    author: itemInfo.author?.uniqueId || '',
    post_date: new Date(itemInfo.createTime * 1000).toISOString(),
    download_date: new Date().toISOString(),
    caption: itemInfo.desc || '',
    likes: itemInfo.stats?.diggCount || 0,
    comments: itemInfo.stats?.commentCount || 0,
    bookmarks: itemInfo.stats?.collectCount || 0,
    shares: itemInfo.stats?.shareCount || 0,
    hashtags: (itemInfo.textExtra?.filter(i => i.type === 1 && i.hashtagName).map(i => `#${i.hashtagName}`).join(',')) || '',
    mentions: (itemInfo.textExtra?.filter(i => i.type === 0 && i.userUniqueId).map(i => `@${i.userUniqueId}`).join(',')) || '',
    music_id: musicInfo.id || '',
    music_title: musicInfo.title || '',
    music_author: musicInfo.authorName || '',
    music_original: musicInfo.original || false
  };
}
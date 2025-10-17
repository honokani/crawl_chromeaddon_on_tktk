// URLパラメータから元のタブIDを取得
const params = new URLSearchParams(window.location.search);
const sourceTabId = params.get('sourceTab');

// ページ読み込み後0.5秒で自動実行
window.addEventListener('DOMContentLoaded', () => {
  setTimeout(autoExecute, 500);
});

async function autoExecute() {
  try {
    // 元のタブの情報を取得
    const tab = await chrome.tabs.get(parseInt(sourceTabId));

    // 動画ページの場合
    if (tab.url?.includes('/video/')) {
      await extractSingle(tab);
    }
    // ユーザーページの場合
    else if (tab.url?.includes('tiktok.com/@')) {
      await extractAll(tab);
    }
    else {
      showStatus('TikTokのページを開いてください', 'error');
    }
  } catch (error) {
    showStatus(`エラー: ${error.message}`, 'error');
  }
}

// 単体動画取得
async function extractSingle(tab) {
  try {
    showStatus('動画データ取得中...', 'info');
    const response = await chrome.tabs.sendMessage(tab.id, { action: 'extractData' });
    if (response.success) {
      downloadSingleCSV(response.data);
      showStatus('完了！', 'success');
    }
  } catch (error) {
    showStatus(`エラー: ${error.message}`, 'error');
  }
}

// タブ作成のリトライ機能付き関数
async function createTabWithRetry(url, maxRetries = 5) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const tab = await chrome.tabs.create({ url, active: false });
      return tab;
    } catch (error) {
      if (i === maxRetries - 1) throw error;
      console.log(`タブ作成リトライ ${i + 1}/${maxRetries}`);
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
}

// タブ削除のリトライ機能付き関数
async function removeTabWithRetry(tabId, maxRetries = 5) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      await chrome.tabs.remove(tabId);
      return;
    } catch (error) {
      if (i === maxRetries - 1) {
        console.error(`タブ削除失敗: ${tabId}`, error);
        return; // 削除失敗しても続行
      }
      console.log(`タブ削除リトライ ${i + 1}/${maxRetries}`);
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
}

// タブが完全に読み込まれるまで待機
async function waitForTabLoad(tabId, timeout = 10000) {
  const startTime = Date.now();

  while (Date.now() - startTime < timeout) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab.status === 'complete') {
        // さらに1秒待ってJavaScriptの実行を確実にする
        await new Promise(resolve => setTimeout(resolve, 1000));
        return true;
      }
    } catch (error) {
      // タブが既に閉じられている場合
      return false;
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  return false;
}

// 全動画取得
async function extractAll(tab) {
  try {
    // 動画URLリスト取得
    const urlResponse = await chrome.tabs.sendMessage(tab.id, { action: 'getVideoUrls' });
    const urls = urlResponse.urls;

    if (!urls || urls.length === 0) {
      showStatus('動画が見つかりません。ページを下までスクロールしてください', 'error');
      return;
    }

    showProgress(`${urls.length}件の動画を処理中...`);

    const allData = [];

    // 各動画を順番に処理
    for (let i = 0; i < urls.length; i++) {
      showProgress(`処理中: ${i + 1}/${urls.length}`);

      let newTab = null;
      try {
        // タブ操作の前に少し待機
        await new Promise(resolve => setTimeout(resolve, 500));

        // 新しいタブで開く（リトライ付き）
        newTab = await createTabWithRetry(urls[i]);

        // ページが完全に読み込まれるまで待機
        const loaded = await waitForTabLoad(newTab.id);

        if (!loaded) {
          console.error(`動画 ${i + 1} のページ読み込みタイムアウト`);
          continue;
        }

        // データ取得
        const response = await chrome.tabs.sendMessage(newTab.id, { action: 'extractData' });
        if (response.success) {
          allData.push(response.data);
        }
      } catch (e) {
        console.error(`動画 ${i + 1} の処理に失敗:`, e);
      } finally {
        // タブを閉じる（リトライ付き）
        if (newTab) {
          await new Promise(resolve => setTimeout(resolve, 500));
          await removeTabWithRetry(newTab.id);
        }
      }
    }

    // CSV出力
    if (allData.length > 0) {
      downloadBulkCSV(allData);
      showStatus(`完了！ ${allData.length}件の動画データを取得しました`, 'success');
    } else {
      showStatus('データを取得できませんでした', 'error');
    }

  } catch (error) {
    showStatus(`エラー: ${error.message}`, 'error');
  }
}

function showStatus(message, type) {
  const status = document.getElementById('status');
  status.textContent = message;
  status.className = type;
}

function showProgress(message) {
  const progress = document.getElementById('progress');
  progress.textContent = message;
}

// CSV作成時に全フィールドをダブルクォートで囲む
function escapeCSV(value) {
  if (value === null || value === undefined) return '""';
  return `"${String(value).replace(/"/g, '""')}"`;
}

function downloadSingleCSV(data) {
  const headers = ['file_id', 'url', 'author', 'post_date', 'download_date', 'caption', 'likes', 'comments', 'bookmarks', 'shares', 'hashtags', 'mentions', 'music_id', 'music_title', 'music_author', 'music_original'];

  const row = [
    data.file_id, data.url, data.author, data.post_date, data.download_date,
    data.caption, data.likes, data.comments, data.bookmarks,
    data.shares, data.hashtags, data.mentions, data.music_id,
    data.music_title, data.music_author, data.music_original
  ].map(escapeCSV);

  const csv = '\uFEFF' + headers.map(escapeCSV).join(',') + '\n' + row.join(',');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `tiktok_${data.file_id}.csv`;
  a.click();
}

function downloadBulkCSV(dataArray) {
  const headers = ['file_id', 'url', 'author', 'post_date', 'download_date', 'caption', 'likes', 'comments', 'bookmarks', 'shares', 'hashtags', 'mentions', 'music_id', 'music_title', 'music_author', 'music_original'];

  const rows = dataArray.map(data => [
    data.file_id, data.url, data.author, data.post_date, data.download_date,
    data.caption, data.likes, data.comments, data.bookmarks,
    data.shares, data.hashtags, data.mentions, data.music_id,
    data.music_title, data.music_author, data.music_original
  ].map(escapeCSV));

  // ユーザー名を最初のデータから取得
  const username = dataArray[0]?.author || 'unknown';

  const csv = '\uFEFF' + headers.map(escapeCSV).join(',') + '\n' + rows.map(r => r.join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `tiktok_${username}_all.csv`;
  a.click();
}
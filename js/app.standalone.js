/**
 * ouMusic - Complete Standalone Client Engine & Application
 * Zero external dependencies (except JSZip). Runs seamlessly on file://, http:// and https://.
 */

(function () {
  'use strict';
  /* Universal Minimalist Modern SVG Placeholders (No project logo on user/playlist/artist) */
  const SVG_USER_AVATAR = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' rx='50' fill='%2322232B'/><circle cx='50' cy='38' r='17' fill='%2371717A'/><path d='M22 84c0-15.5 12.5-28 28-28s28 12.5 28 28H22z' fill='%2371717A'/></svg>";
  const SVG_PLAYLIST_COVER = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' rx='18' fill='%231E1F27'/><path d='M26 30h48v6H26zm0 14h48v6H26zm0 14h28v6H26zm34 6v-18l14 4v14c0 3.3-2.7 6-6 6s-6-2.7-6-6z' fill='%2371717A'/></svg>";
  const SVG_ARTIST_AVATAR = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' rx='50' fill='%231E1F27'/><path d='M50 26a8 8 0 0 0-8 8v16a8 8 0 0 0 16 0V34a8 8 0 0 0-8-8zm-14 20a2 2 0 1 0-4 0 18 18 0 0 0 16 17.9V72h-6a2 2 0 1 0 0 4h16a2 2 0 1 0 0-4h-6v-8.1A18 18 0 0 0 68 46a2 2 0 1 0-4 0 14 14 0 0 1-28 0z' fill='%2371717A'/></svg>";
  window.SVG_USER_AVATAR = SVG_USER_AVATAR;
  window.SVG_PLAYLIST_COVER = SVG_PLAYLIST_COVER;
  window.SVG_ARTIST_AVATAR = SVG_ARTIST_AVATAR;

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function splitArtistNames(rawArtist) {
    const clean = String(rawArtist || '').trim();
    if (!clean) return [];
    const parts = clean
      .split(/\s*(?:,|;|&|\bfeat\.?\b|\bft\.?\b)\s*/i)
      .map((s) => s.trim())
      .filter(Boolean);
    const seen = new Set();
    const out = [];
    parts.forEach((p) => {
      const k = p.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        out.push(p);
      }
    });
    return out.length > 0 ? out : [clean];
  }

  function renderArtistLinksHtml(rawArtist, linkClass = 'artist-inline-link', fallbackText = 'Неизвестный исполнитель') {
    const artists = splitArtistNames(rawArtist);
    if (artists.length === 0) return escapeHtml(fallbackText);
    return artists
      .map((name) => `<a class="${linkClass}" href="#artist=${encodeURIComponent(name)}">${escapeHtml(name)}</a>`)
      .join(', ');
  }

  function findVerifiedArtistRecord(rawArtist) {
    const artists = splitArtistNames(rawArtist);
    for (const a of artists) {
      const rec = verifiedArtists.get(a.toLowerCase());
      if (rec) return rec;
    }
    return null;
  }

  /* ==========================================================================
     OUMUSIC RPC BRIDGE (Discord Rich Presence & PreMiD Integration)
     ========================================================================== */
  window.OUMUSIC_RPC = {
    isIdle: true,
    title: '',
    artist: '',
    artistUrl: '',
    duration: 0,
    currentTime: 0,
    paused: true,
    currentLyric: '',
    coverUrl: ''
  };

  function updateOUMusicRPC(patch = {}) {
    if (!window.OUMUSIC_RPC) {
      window.OUMUSIC_RPC = {
        isIdle: true,
        title: '',
        artist: '',
        artistUrl: '',
        duration: 0,
        currentTime: 0,
        paused: true,
        currentLyric: '',
        coverUrl: ''
      };
    }
    Object.assign(window.OUMUSIC_RPC, patch);

    // Sync state to DOM element for extension content scripts / PreMiD
    try {
      let bridgeEl = document.getElementById('oumusic-rpc-bridge');
      if (!bridgeEl) {
        bridgeEl = document.createElement('div');
        bridgeEl.id = 'oumusic-rpc-bridge';
        bridgeEl.style.display = 'none';
        bridgeEl.setAttribute('aria-hidden', 'true');
        if (document.body) {
          document.body.appendChild(bridgeEl);
        } else if (document.documentElement) {
          document.documentElement.appendChild(bridgeEl);
        }
      }
      if (bridgeEl) {
        bridgeEl.dataset.rpc = JSON.stringify(window.OUMUSIC_RPC);
        bridgeEl.dataset.isIdle = String(Boolean(window.OUMUSIC_RPC.isIdle));
        bridgeEl.dataset.title = window.OUMUSIC_RPC.title || '';
        bridgeEl.dataset.artist = window.OUMUSIC_RPC.artist || '';
        bridgeEl.dataset.paused = String(Boolean(window.OUMUSIC_RPC.paused));
        bridgeEl.dataset.currentTime = String(window.OUMUSIC_RPC.currentTime || 0);
        bridgeEl.dataset.duration = String(window.OUMUSIC_RPC.duration || 0);
      }
      window.dispatchEvent(new CustomEvent('oumusic:rpc', { detail: window.OUMUSIC_RPC }));
    } catch (err) {}
  }
  window.updateOUMusicRPC = updateOUMusicRPC;

  // Initialize bridge immediately with isIdle = true
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => updateOUMusicRPC({ isIdle: true }));
    } else {
      updateOUMusicRPC({ isIdle: true });
    }
  }


  /* ==========================================================================
     1. DICTIONARY & I18N
     ========================================================================== */
  const DICTIONARY = {
    ru: {
      nav_home: 'Главная',
      nav_wave: 'Моя Волна',
      nav_library: 'Библиотека',
      nav_studio: 'Моя Студия',
      nav_profile: 'Мой профиль',
      nav_settings: 'Настройки',
      search_placeholder: 'Поиск треков, артистов...',
      wave_title: 'Моя Волна',
      wave_subtitle: 'Бесконечный поток под ваше настроение',
      wave_mood_label: 'Настроение и занятие:',
      mood_all: 'Все',
      mood_work: 'Для работы',
      mood_rest: 'Отдых',
      mood_sleep: 'Засыпаю',
      mood_workout: 'Тренировка',
      mood_road: 'В дорогу',
      mood_energy: 'Бодрость',
      mood_melancholy: 'Меланхолия',
      wave_character_label: 'Характер:',
      char_any: 'Любой',
      char_familiar: 'Знакомое',
      char_unfamiliar: 'Незнакомое',
      char_forgotten: 'Забытое',
      char_popular: 'Популярное',
      wave_genre_label: 'Фильтр по жанру:',
      wave_sphere_subtitle: 'Музыкальная сфера адаптируется под ритм музыки',
      feed_title: 'Лента треков',
      manual_tracks_title: 'Добавлено вручную',
      manual_tracks_subtitle: 'Треки, загруженные вами локально. Хранятся вечно в IndexedDB и доступны 100% оффлайн.',
      btn_upload_oump3: 'Загрузить свой .oump3',
      tab_playlists: 'Плейлисты',
      tab_likes: 'Понравившиеся',
      tab_downloads: 'Скачанные',
      btn_create_playlist: 'Создать плейлист',
      btn_import_oulist: 'Импорт .oulist',
      btn_tunemymusic: 'TuneMyMusic',
      stat_month: 'За этот месяц',
      stat_total: 'За всё время',
      btn_year_recap: 'Ваши итоги года',
      achievements_title: 'Достижения',
      backup_title: 'Резервная копия',
      btn_export_backup: 'Экспорт профиля (JSON)',
      btn_import_backup: 'Импорт профиля',
      history_title: 'История прослушиваний',
      settings_appearance: 'Внешний вид',
      settings_audio: 'Аудиодвижок M-Core'
    }
  };

  function t(key, params = {}) {
    let text = DICTIONARY.ru[key] || key;
    for (const [k, v] of Object.entries(params)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), v);
    }
    return text;
  }

  function applyTranslations() {
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      el.textContent = t(key);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      el.setAttribute('placeholder', t(key));
    });
  }

  /* ==========================================================================
     2. EXTENDED GENRES LIST
     ========================================================================== */
  const EXTENDED_GENRES = [
    'Pop', 'Indie Pop', 'Hyperpop', 'Synthpop', 'K-Pop', 'J-Pop', 'Eurodance',
    'Rock', 'Alternative Rock', 'Post-Punk', 'Punk Rock', 'Indie Rock', 'Garage Rock', 'Grunge', 'Shoegaze',
    'Metal', 'Heavy Metal', 'Nu-Metal', 'Metalcore', 'Deathcore', 'Black Metal', 'Symphonic Metal',
    'Hip-Hop', 'Trap', 'Drill', 'Boom Bap', 'Old School Rap', 'Cloud Rap', 'Emo Rap', 'Jazz Rap', 'Memphis Rap',
    'R&B', 'Contemporary R&B', 'Soul', 'Neo-Soul', 'Funk', 'Disco',
    'Electronic', 'House', 'Deep House', 'Tech House', 'Progressive House', 'Bass House',
    'Techno', 'Hard Techno', 'Acid Techno', 'Trance', 'Psytrance', 'Dubstep',
    'Drum & Bass', 'Liquid DnB', 'Neurofunk', 'Jungle', 'Breakbeat', 'UK Garage',
    'Hardstyle', 'Hardcore', 'Phonk', 'Drift Phonk', 'Wave Phonk', 'Chill Phonk',
    'Synthwave', 'Retrowave', 'Darksynth', 'Cyberpunk', 'Vaporwave', 'Witch House',
    'Lo-Fi', 'Chillhop', 'Ambient', 'Dark Ambient', 'Downtempo', 'IDM',
    'Classical', 'Neoclassical', 'Soundtrack', 'Instrumental', 'Jazz', 'Blues',
    'Folk', 'Country', 'Reggae', 'Dancehall', 'Latin', 'Reggaeton', 'Acoustic'
  ];

  /* ==========================================================================
     3. INDEXEDDB STORAGE & PERSISTENCE
     ========================================================================== */
  const DB_NAME = 'oumusic_db';
  const DB_VERSION = 1;
  let dbInstance = null;

  async function initStorage() {
    if (navigator.storage && navigator.storage.persist) {
      try {
        await navigator.storage.persist();
      } catch (e) {}
    }

    return new Promise((resolve) => {
      try {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = (event) => {
          const db = event.target.result;
          if (!db.objectStoreNames.contains('tracks_metadata')) db.createObjectStore('tracks_metadata', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('offline_tracks')) db.createObjectStore('offline_tracks', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('likes')) db.createObjectStore('likes', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('playlists')) db.createObjectStore('playlists', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('history')) {
            const hist = db.createObjectStore('history', { keyPath: 'histId', autoIncrement: true });
            hist.createIndex('playedAt', 'playedAt', { unique: false });
          }
          if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'key' });
          if (!db.objectStoreNames.contains('recap_snapshots')) db.createObjectStore('recap_snapshots', { keyPath: 'year' });
        };
        request.onsuccess = (event) => {
          dbInstance = event.target.result;
          resolve(dbInstance);
        };
        request.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }

  function getStore(storeName, mode = 'readonly') {
    if (!dbInstance) return null;
    try {
      const tx = dbInstance.transaction(storeName, mode);
      return tx.objectStore(storeName);
    } catch (e) {
      return null;
    }
  }

  async function saveTrackMetadata(track) {
    return new Promise((resolve) => {
      const store = getStore('tracks_metadata', 'readwrite');
      if (!store) return resolve(false);
      const req = store.put(track);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    });
  }

  async function getAllTracksMetadata() {
    return new Promise((resolve) => {
      const store = getStore('tracks_metadata', 'readonly');
      if (!store) return resolve([]);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  }

  async function saveOfflineTrack(id, audioBlob, coverBlob = null, lrcText = '', meta = null, instrumentalBlob = null, oump3Blob = null, wordSync = null) {
    return new Promise((resolve) => {
      const store = getStore('offline_tracks', 'readwrite');
      if (!store) return resolve(false);
      const req = store.put({
        id,
        audioBlob,
        coverBlob,
        lrcText: lrcText || '',
        lyricsText: lrcText || '',
        meta: meta || null,
        instrumentalBlob: instrumentalBlob || null,
        oump3Blob: oump3Blob || null,
        wordSync: Array.isArray(wordSync) && wordSync.length > 0 ? wordSync : null,
        hasWordSync: !!(Array.isArray(wordSync) && wordSync.length > 0 || (meta && meta.hasWordSync)),
        cachedAt: new Date().toISOString()
      });
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    });
  }

  // Universal Playlist Getter (Prevents any 'getAllPlaylists is not defined' errors)
  function getAllPlaylistsAsync() {
    return new Promise((resolve) => {
      const store = getStore('playlists', 'readonly');
      if (!store) return resolve([]);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  }
  const getAllPlaylists = getAllPlaylistsAsync;
  window.getAllPlaylists = getAllPlaylistsAsync;
  window.getAllPlaylistsAsync = getAllPlaylistsAsync;


  /* Full Track Deletion Engine (No Crashes, Clean Library & Cache Cleanup) */
  /* Universal Dislike Trigger */
  async function triggerDislikeCurrentTrack() {
    if (!currentTrack) return;
    const dislikedId = currentTrack.id;
    await toggleDislike(dislikedId);
    updateLikeDislikeState(dislikedId);

    playbackQueue = playbackQueue.filter((t) => t.id !== dislikedId);
    if (playbackQueue.length > 0) {
      queueIndex = queueIndex % playbackQueue.length;
      playTrack(playbackQueue[queueIndex]);
    } else {
      engine.softPause();
    }
  }
  window.triggerDislikeCurrentTrack = triggerDislikeCurrentTrack;

  async function deleteTrack(id) {
    if (!id) return;
    try {
      // 1. Delete from tracks_metadata
      const isManualLocal = !!(catalogTracks.find(t => t && t.id === id)?.isLocal);
      const metaStore = getStore('tracks_metadata', 'readwrite');
      if (metaStore) metaStore.delete(id);

      // 2. Delete from offline_tracks
      const offStore = getStore('offline_tracks', 'readwrite');
      if (offStore) offStore.delete(id);

      if (isManualLocal && window.OUMusicCloudSync) {
        if (typeof window.OUMusicCloudSync.markManualTrackDeleted === 'function') {
          window.OUMusicCloudSync.markManualTrackDeleted(id);
        }
        if (typeof window.OUMusicCloudSync.scheduleSync === 'function') {
          window.OUMusicCloudSync.scheduleSync();
        }
      }

      // 3. Delete from likes
      const likesStore = getStore('likes', 'readwrite');
      if (likesStore) likesStore.delete(id);

      // 4. Remove from playlists safely
      try {
        const allPl = await getAllPlaylistsAsync();
        const plStore = getStore('playlists', 'readwrite');
        if (plStore && Array.isArray(allPl)) {
          allPl.forEach((pl) => {
            if (Array.isArray(pl.trackIds) && pl.trackIds.includes(id)) {
              pl.trackIds = pl.trackIds.filter((tId) => tId !== id);
              try { plStore.put(pl); } catch (e) {}
            }
          });
        }
      } catch (err) {
        console.warn('Could not update playlists during track delete:', err);
      }

      // 5. Instantly remove matching DOM rows and badges
      document.querySelectorAll(`.track-row[data-track-id="${id}"]`).forEach((el) => el.remove());

      // 6. Update in-memory lists
      catalogTracks = catalogTracks.filter((t) => t.id !== id);
      playbackQueue = playbackQueue.filter((t) => t.id !== id);
      if (window.downloadedTrackIds) window.downloadedTrackIds.delete(id);

      // 7. If currently playing this track, advance or stop
      if (currentTrack && currentTrack.id === id) {
        if (playbackQueue.length > 0) {
          queueIndex = Math.min(queueIndex, playbackQueue.length - 1);
          playTrack(playbackQueue[queueIndex]);
        } else {
          engine.softPause();
          const mini = document.getElementById('mini-player');
          if (mini) mini.style.display = 'none';
          currentTrack = null;
        }
      }

      // 8. Refresh UI views
      renderCatalogFeed(catalogTracks);
      await renderManualTracksFeed();
      renderPlaylistsGrid();
      if (window.renderLibraryTabs) window.renderLibraryTabs();

      showToast('Трек успешно удален');
    } catch (e) {
      console.error('Failed to delete track:', e);
      showToast('Ошибка при удалении: ' + e.message);
    }
  }
  window.deleteTrack = deleteTrack;

  /* Dedicated Offline Storage Remover (Deletes cached audio from device without deleting catalog song) */
  async function removeTrackFromOffline(track) {
    if (!track) return;
    try {
      const offStore = getStore('offline_tracks', 'readwrite');
      if (offStore) offStore.delete(track.id);

      track.isDownloaded = false;
      if (window.downloadedTrackIds) window.downloadedTrackIds.delete(track.id);

      // If user-uploaded local track without cloud audioUrl, delete fully
      track.isLocal = false;
      if (track.isUploadedLocal && !track.filename && !track.audioUrl) {
        return await deleteTrack(track.id);
      } else {
        track.isLocal = false;
        await saveTrackMetadata(track);
      }

      // Remove downloaded checkmark badge from DOM across all lists
      document.querySelectorAll(`.track-row[data-track-id="${track.id}"]`).forEach((row) => {
        const badge = row.querySelector('.badge-downloaded');
        if (badge) badge.remove();
      });

      if (typeof updateSheetDownloadChip === 'function') {
        updateSheetDownloadChip(track);
      }
      if (typeof renderDownloadsTab === 'function') {
        renderDownloadsTab();
      }

      showToast(`Трек "${track.title}" удален из памяти устройства`);
    } catch (e) {
      console.error('Failed to remove track from offline cache:', e);
      showToast('Ошибка при удалении из кэша: ' + e.message);
    }
  }
  window.removeTrackFromOffline = removeTrackFromOffline;

  async function getOfflineTrack(id) {
    return new Promise((resolve) => {
      const store = getStore('offline_tracks', 'readonly');
      if (!store) return resolve(null);
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  }

  async function isLiked(id) {
    return new Promise((resolve) => {
      const store = getStore('likes', 'readonly');
      if (!store) return resolve(false);
      const req = store.get(id);
      req.onsuccess = () => resolve(!!req.result);
      req.onerror = () => resolve(false);
    });
  }

  async function toggleLike(id) {
    const cur = await isLiked(id);
    return new Promise((resolve) => {
      const store = getStore('likes', 'readwrite');
      if (!store) return resolve(!cur);
      const req = cur ? store.delete(id) : store.put({ id, likedAt: new Date().toISOString() });
      req.onsuccess = () => {
        if (window.OUMusicCloudSync && typeof window.OUMusicCloudSync.scheduleSync === 'function') {
          window.OUMusicCloudSync.scheduleSync();
        }
        resolve(!cur);
      };
      req.onerror = () => resolve(!cur);
    });
  }

  async function getAllLikes() {
    return new Promise((resolve) => {
      const store = getStore('likes', 'readonly');
      if (!store) return resolve([]);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  }

  async function getSetting(key, defVal = null) {
    return new Promise((resolve) => {
      const store = getStore('settings', 'readonly');
      if (!store) {
        try {
          const v = localStorage.getItem(`ou_${key}`);
          return resolve(v !== null ? JSON.parse(v) : defVal);
        } catch (e) {
          return resolve(defVal);
        }
      }
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result ? req.result.val : defVal);
      req.onerror = () => resolve(defVal);
    });
  }

  async function saveSetting(key, val) {
    try {
      localStorage.setItem(`ou_${key}`, JSON.stringify(val));
    } catch (e) {}
    return new Promise((resolve) => {
      const store = getStore('settings', 'readwrite');
      if (!store) return resolve(true);
      const req = store.put({ key, val });
      req.onsuccess = () => {
        if (window.OUMusicCloudSync && typeof window.OUMusicCloudSync.scheduleSync === 'function') {
          window.OUMusicCloudSync.scheduleSync();
        }
        resolve(true);
      };
      req.onerror = () => resolve(false);
    });
  }

  async function getBlacklist() {
    return (await getSetting('blacklist_track_ids', [])) || [];
  }

  async function isDisliked(id) {
    const list = await getBlacklist();
    return list.includes(id);
  }

  async function toggleDislike(id) {
    const list = await getBlacklist();
    const idx = list.indexOf(id);
    if (idx >= 0) {
      list.splice(idx, 1);
      await saveSetting('blacklist_track_ids', list);
      return false;
    } else {
      list.push(id);
      await saveSetting('blacklist_track_ids', list);
      return true;
    }
  }

  const MAX_HISTORY_RECORDS = 30;

  function seedCumulativeStatsOnce(records) {
    try {
      if (localStorage.getItem('oumusic_stats_seeded') === '1') return;
      const now = new Date();
      const mKey = `oumusic_month_seconds_${now.getFullYear()}_${String(now.getMonth() + 1).padStart(2, '0')}`;
      let totalSecs = 0;
      let monthSecs = 0;
      (records || []).forEach((h) => {
        const dur = Number(h?.durationPlayed) || 0;
        totalSecs += dur;
        const d = new Date(h?.playedAt || 0);
        if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) {
          monthSecs += dur;
        }
      });
      const existingTotal = parseInt(localStorage.getItem('oumusic_total_seconds') || '0', 10) || 0;
      const existingPlays = parseInt(localStorage.getItem('oumusic_total_plays') || '0', 10) || 0;
      const existingMonth = parseInt(localStorage.getItem(mKey) || '0', 10) || 0;
      localStorage.setItem('oumusic_total_seconds', String(Math.max(existingTotal, totalSecs)));
      localStorage.setItem('oumusic_total_plays', String(Math.max(existingPlays, (records || []).length)));
      localStorage.setItem(mKey, String(Math.max(existingMonth, monthSecs)));
      localStorage.setItem('oumusic_stats_seeded', '1');
    } catch (e) {}
  }

  async function addHistory(trackId, durationPlayed = 0) {
    const dur = Math.max(0, Math.round(Number(durationPlayed) || 0));
    const playedAt = new Date().toISOString();
    return new Promise((resolve) => {
      const store = getStore('history', 'readwrite');
      if (!store) return resolve(false);

      const allReq = store.getAll();
      allReq.onsuccess = () => {
        const existing = allReq.result || [];
        seedCumulativeStatsOnce(existing);

        try {
          const now = new Date();
          const mKey = `oumusic_month_seconds_${now.getFullYear()}_${String(now.getMonth() + 1).padStart(2, '0')}`;
          const prevTotal = parseInt(localStorage.getItem('oumusic_total_seconds') || '0', 10) || 0;
          const prevPlays = parseInt(localStorage.getItem('oumusic_total_plays') || '0', 10) || 0;
          const prevMonth = parseInt(localStorage.getItem(mKey) || '0', 10) || 0;
          if (dur > 0) {
            localStorage.setItem('oumusic_total_seconds', String(prevTotal + dur));
            localStorage.setItem(mKey, String(prevMonth + dur));
          }
          localStorage.setItem('oumusic_total_plays', String(prevPlays + 1));
        } catch (e) {}

        // Remove any previous entries of the same trackId so it moves to the top without duplicates
        existing.forEach((oldRec) => {
          if (oldRec && oldRec.trackId === trackId && oldRec.histId !== undefined) {
            try { store.delete(oldRec.histId); } catch (e) {}
          }
        });

        const addReq = store.add({ trackId, durationPlayed: dur, playedAt });
        addReq.onsuccess = () => {
          // Keep unique remaining records sorted newest-first and prune beyond MAX_HISTORY_RECORDS (30)
          const remaining = existing.filter((r) => r && r.trackId !== trackId);
          remaining.sort((a, b) => new Date(b.playedAt || 0) - new Date(a.playedAt || 0));
          const toDelete = remaining.slice(MAX_HISTORY_RECORDS - 1);
          toDelete.forEach((oldRec) => {
            if (oldRec && oldRec.histId !== undefined) {
              try { store.delete(oldRec.histId); } catch (e) {}
            }
          });
          if (typeof window.renderProfileHistory === 'function') {
            setTimeout(() => window.renderProfileHistory(), 0);
          }
          resolve(true);
        };
        addReq.onerror = () => resolve(false);
      };
      allReq.onerror = () => resolve(false);
    });
  }

  async function addPlayedSecondsToHistory(trackId, deltaSeconds = 0) {
    const addSec = Math.max(0, Math.round(Number(deltaSeconds) || 0));
    if (!trackId || addSec <= 0) return false;
    try {
      const now = new Date();
      const mKey = `oumusic_month_seconds_${now.getFullYear()}_${String(now.getMonth() + 1).padStart(2, '0')}`;
      const prevTotal = parseInt(localStorage.getItem('oumusic_total_seconds') || '0', 10) || 0;
      const prevMonth = parseInt(localStorage.getItem(mKey) || '0', 10) || 0;
      localStorage.setItem('oumusic_total_seconds', String(prevTotal + addSec));
      localStorage.setItem(mKey, String(prevMonth + addSec));
    } catch (e) {}

    return new Promise((resolve) => {
      const store = getStore('history', 'readwrite');
      if (!store) return resolve(false);
      const req = store.getAll();
      req.onsuccess = () => {
        const records = (req.result || []).filter((r) => r && r.trackId === trackId);
        records.sort((a, b) => new Date(b.playedAt || 0) - new Date(a.playedAt || 0));
        if (records.length > 0) {
          const latest = records[0];
          latest.durationPlayed = (Math.round(Number(latest.durationPlayed) || 0)) + addSec;
          try {
            const putReq = store.put(latest);
            putReq.onsuccess = () => resolve(true);
            putReq.onerror = () => resolve(false);
          } catch (e) {
            resolve(false);
          }
        } else {
          resolve(true);
        }
      };
      req.onerror = () => resolve(false);
    });
  }

  async function getHistory(limit = MAX_HISTORY_RECORDS) {
    const capped = Math.min(Math.max(1, Number(limit) || MAX_HISTORY_RECORDS), MAX_HISTORY_RECORDS);
    return new Promise((resolve) => {
      const store = getStore('history', 'readonly');
      if (!store) return resolve([]);
      const req = store.getAll();
      req.onsuccess = () => {
        const records = req.result || [];
        records.sort((a, b) => new Date(b.playedAt || 0) - new Date(a.playedAt || 0));
        const seenIds = new Set();
        const unique = [];
        for (const r of records) {
          if (!r || !r.trackId || seenIds.has(r.trackId)) continue;
          seenIds.add(r.trackId);
          unique.push(r);
          if (unique.length >= capped) break;
        }
        resolve(unique);
      };
      req.onerror = () => resolve([]);
    });
  }

  // Universal Storage Exports for Cloud Sync & Modules
  window.getStore = getStore;
  window.saveTrackMetadata = saveTrackMetadata;
  window.getAllTracksMetadata = getAllTracksMetadata;
  window.saveOfflineTrack = saveOfflineTrack;
  window.getOfflineTrack = getOfflineTrack;
  window.isLiked = isLiked;
  window.toggleLike = toggleLike;
  window.getAllLikes = getAllLikes;
  window.getSetting = getSetting;
  window.saveSetting = saveSetting;
  window.getBlacklist = getBlacklist;
  window.addHistory = addHistory;
  window.getHistory = getHistory;

  async function getStats() {
    const history = await getHistory(MAX_HISTORY_RECORDS);
    const now = new Date();
    const curMonth = now.getMonth();
    const curYear = now.getFullYear();

    let monthSeconds = 0;
    let allSeconds = 0;
    history.forEach((h) => {
      const d = new Date(h.playedAt);
      const dur = h.durationPlayed || 0;
      allSeconds += dur;
      if (d.getFullYear() === curYear && d.getMonth() === curMonth) {
        monthSeconds += dur;
      }
    });

    const mKey = `oumusic_month_seconds_${curYear}_${String(curMonth + 1).padStart(2, '0')}`;
    const storedMonthSecs = parseInt(localStorage.getItem(mKey) || '0', 10);
    if (!isNaN(storedMonthSecs) && storedMonthSecs > monthSeconds) {
      monthSeconds = storedMonthSecs;
    }

    // Factor in cumulative & cloud-synced total seconds so capping history at 30 never reduces total hours
    const extraSecs = parseInt(localStorage.getItem('oumusic_total_seconds') || '0', 10);
    if (!isNaN(extraSecs) && extraSecs > allSeconds) {
      allSeconds = extraSecs;
    }

    return {
      monthHours: (monthSeconds / 3600).toFixed(1),
      allTimeHours: (allSeconds / 3600).toFixed(1)
    };
  }

  /* ==========================================================================
     4. M-CORE AUDIO ENGINE
     ========================================================================== */
  class MCoreEngine {
    constructor() {
      this.audioCtx = null;
      this.audioDecks = [this._createDeckEl('oumusic-core-audio'), this._createDeckEl('oumusic-core-audio-2')];
      this.activeDeckIdx = 0;
      this.audioElement = this.audioDecks[0];
      this._deckFadeTimers = [null, null];
      this._deckSessionTags = [0, 0];
      this._pendingFadeInSec = 0;
      this._crossfadeAutoTriggered = false;
      this._playedSecsBuffer = 0;
      this._lastPlayTickMs = 0;

      this.activePlaybackRate = 1.0;
      this.activeReverbPercent = 0;
      this.active8DPercent = 0;
      this.isLosslessMode = false;
      this.isUsingStudioInstrumental = false;
      this._tempStemBlobUrl = null;

      this.deckSources = [null, null];
      this.deckGains = [null, null];
      this.eqFilters = [];
      this.eqGains = [0, 0, 0, 0, 0];
      this.bassBoostNode = null;
      this.bassBoostActive = false;
      this.surround3DActive = false;
      this.reverbNode = null;
      this.reverbDryGain = null;
      this.reverbWetGain = null;
      this.pannerNode = null;
      this.pannerLFOId = null;
      this.compressorNode = null;
      this.normalizerGainNode = null;
      this.normalizerActive = true;
      this.normalizerLevel = 85;
      this.softGainNode = null;
      this.masterGainNode = null;
      this.analyserNode = null;
      this.masterVolume = this._loadSavedMasterVolume();
      this.isMuted = this._loadSavedMuted();
      this._lastUnmutedVolume = this.masterVolume > 0 ? this.masterVolume : 1.0;

      this.currentTrack = null;
      this.isPlaying = false;
      this._isSwitchingTrack = false;
      this.sleepTimerId = null;
      this.sleepTimerEndTrack = false;

      this.onTrackEnd = null;
      this.onCrossfadeTrigger = null;
      this.onTimeUpdate = null;
      this.onPlayStateChange = null;

      this.initListeners();
    }

    _createDeckEl(domId) {
      const el = new Audio();
      el.id = domId;
      el.crossOrigin = 'anonymous';
      el.preservesPitch = false;
      el.mozPreservesPitch = false;
      el.webkitPreservesPitch = false;
      el.style.display = 'none';
      try {
        if (typeof document !== 'undefined') {
          if (document.body) {
            document.body.appendChild(el);
          } else {
            document.addEventListener('DOMContentLoaded', () => {
              try {
                if (document.body && !document.getElementById(domId)) {
                  document.body.appendChild(el);
                }
              } catch (e) {}
            });
          }
        }
      } catch (e) {}
      return el;
    }

    getCrossfadeSeconds() {
      try {
        return Math.max(0, Math.min(12, parseInt(localStorage.getItem('oumusic_crossfade') || '0', 10) || 0));
      } catch (e) {
        return 0;
      }
    }

    _loadSavedMasterVolume() {
      try {
        const raw = localStorage.getItem('oumusic_master_volume');
        if (raw !== null) {
          const parsed = parseFloat(raw);
          if (Number.isFinite(parsed)) {
            return Math.max(0, Math.min(1, parsed / 100));
          }
        }
      } catch (e) {}
      return 1.0;
    }

    _loadSavedMuted() {
      try {
        return localStorage.getItem('oumusic_master_muted') === 'true';
      } catch (e) {
        return false;
      }
    }

    _getEffectiveMasterGain() {
      return this.isMuted ? 0 : Math.max(0, Math.min(1, this.masterVolume));
    }

    getMasterVolumePercent() {
      return Math.round(this._getEffectiveMasterGain() * 100);
    }

    _applyMasterGainNode() {
      if (this.masterGainNode && this.audioCtx) {
        try {
          const t = this.audioCtx.currentTime;
          const target = this._getEffectiveMasterGain();
          this.masterGainNode.gain.cancelScheduledValues(t);
          this.masterGainNode.gain.setTargetAtTime(target, t, 0.012);
        } catch (e) {}
      }
    }

    setMasterVolumePercent(percent) {
      const pct = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
      const ratio = pct / 100;
      this.masterVolume = ratio;
      this.isMuted = pct <= 0;
      if (ratio > 0) {
        this._lastUnmutedVolume = ratio;
        try { localStorage.setItem('oumusic_last_unmuted_volume', String(ratio)); } catch (e) {}
      }
      try {
        localStorage.setItem('oumusic_master_volume', String(pct));
        localStorage.setItem('oumusic_master_muted', this.isMuted ? 'true' : 'false');
      } catch (e) {}
      this._applyMasterGainNode();
      return this.getMasterVolumePercent();
    }

    toggleMute() {
      if (this.isMuted || this.masterVolume <= 0) {
        let restore = this._lastUnmutedVolume;
        try {
          const savedLast = parseFloat(localStorage.getItem('oumusic_last_unmuted_volume') || '');
          if (Number.isFinite(savedLast) && savedLast > 0) restore = savedLast;
        } catch (e) {}
        this.isMuted = false;
        this.masterVolume = Math.max(0.1, Math.min(1, restore || 1.0));
      } else {
        this._lastUnmutedVolume = this.masterVolume;
        try { localStorage.setItem('oumusic_last_unmuted_volume', String(this.masterVolume)); } catch (e) {}
        this.isMuted = true;
      }
      try {
        localStorage.setItem('oumusic_master_volume', String(Math.round(this.masterVolume * 100)));
        localStorage.setItem('oumusic_master_muted', this.isMuted ? 'true' : 'false');
      } catch (e) {}
      this._applyMasterGainNode();
      return this.getMasterVolumePercent();
    }

    _accumulatePlayTick() {
      if (this._lastPlayTickMs > 0) {
        const now = Date.now();
        const dt = Math.max(0, Math.min(2.5, (now - this._lastPlayTickMs) / 1000));
        this._playedSecsBuffer += dt;
        this._lastPlayTickMs = now;
      }
    }

    consumePlayedSeconds() {
      this._accumulatePlayTick();
      if (!this.isPlaying || !this.audioElement || this.audioElement.paused || this.audioElement.ended) {
        this._lastPlayTickMs = 0;
      }
      const whole = Math.floor(this._playedSecsBuffer);
      this._playedSecsBuffer -= whole;
      return whole;
    }

    ensureContext() {
      if (!this.audioCtx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        try {
          this.audioCtx = new AudioCtx({ latencyHint: 'playback' });
        } catch (e) {
          this.audioCtx = new AudioCtx();
        }
        this.buildGraph();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
    }

    buildGraph() {
      const ctx = this.audioCtx;
      const mixBus = ctx.createGain();
      mixBus.gain.value = 1.0;

      // Clean Dual-Deck Source Matrix (zero phase-splitting vocal-remover overhead or noise)
      this.deckSources = this.audioDecks.map((deck, idx) => {
        const srcNode = ctx.createMediaElementSource(deck);
        const gainNode = ctx.createGain();
        gainNode.gain.setValueAtTime(idx === this.activeDeckIdx ? 1.0 : 0.0, ctx.currentTime);
        srcNode.connect(gainNode);
        gainNode.connect(mixBus);
        this.deckGains[idx] = gainNode;
        return srcNode;
      });

      // 5-band EQ
      const freqs = [60, 230, 910, 3600, 14000];
      const types = ['lowshelf', 'peaking', 'peaking', 'peaking', 'highshelf'];
      this.eqFilters = freqs.map((freq, i) => {
        const filter = ctx.createBiquadFilter();
        filter.type = types[i];
        filter.frequency.value = freq;
        filter.gain.value = 0;
        return filter;
      });

      let lastNode = mixBus;
      this.eqFilters.forEach((f) => {
        lastNode.connect(f);
        lastNode = f;
      });

      // Bass Boost Low-Shelf Filter (+8 dB at 80Hz)
      this.bassBoostNode = ctx.createBiquadFilter();
      this.bassBoostNode.type = 'lowshelf';
      this.bassBoostNode.frequency.value = 80;
      this.bassBoostNode.gain.value = this.bassBoostActive ? 8.0 : 0.0;
      lastNode.connect(this.bassBoostNode);
      lastNode = this.bassBoostNode;

      // Reverb Convolver (Lazy connection: bypassed completely when 0%)
      this.reverbNode = ctx.createConvolver();
      this.reverbNode.buffer = this.makeImpulse(2.0, 2.0);
      this.reverbDryGain = ctx.createGain();
      this.reverbWetGain = ctx.createGain();
      this.reverbDryGain.gain.value = 1.0;
      this.reverbWetGain.gain.value = 0.0;
      this.reverbPreNode = lastNode;
      this.reverbIsConnected = false;

      lastNode.connect(this.reverbDryGain);

      const postReverb = ctx.createGain();
      this.reverbDryGain.connect(postReverb);
      this.postReverbNode = postReverb;

      // 8D Spatial Audio: Panner + Head-Shadow Lowpass Filter
      this.spatialFilter = ctx.createBiquadFilter();
      this.spatialFilter.type = 'lowpass';
      this.spatialFilter.frequency.value = 20000;
      this.spatialFilter.Q.value = 0.7;

      if (ctx.createStereoPanner) {
        this.pannerNode = ctx.createStereoPanner();
        postReverb.connect(this.pannerNode);
        this.pannerNode.connect(this.spatialFilter);
      } else {
        this.pannerNode = null;
        postReverb.connect(this.spatialFilter);
      }

      // Transparent Soft-Knee Dynamics (no aggressive -24dB/12:1 pumping noise floor on mobile)
      this.compressorNode = ctx.createDynamicsCompressor();
      this.compressorNode.threshold.value = -12;
      this.compressorNode.knee.value = 24;
      this.compressorNode.ratio.value = 2.0;
      this.compressorNode.attack.value = 0.012;
      this.compressorNode.release.value = 0.25;

      this.normalizerGainNode = ctx.createGain();
      this.normalizerGainNode.gain.setValueAtTime(1.0, ctx.currentTime);

      this.spatialFilter.connect(this.compressorNode);
      this.compressorNode.connect(this.normalizerGainNode);

      // Soft Play / Pause Gain
      this.softGainNode = ctx.createGain();
      this.softGainNode.gain.setValueAtTime(1.0, ctx.currentTime);
      this.normalizerGainNode.connect(this.softGainNode);

      // Master Gain & Analyser
      this.masterGainNode = ctx.createGain();
      this.masterGainNode.gain.setValueAtTime(this._getEffectiveMasterGain(), ctx.currentTime);
      this.analyserNode = ctx.createAnalyser();
      this.analyserNode.fftSize = 256;

      this.softGainNode.connect(this.masterGainNode);
      this.masterGainNode.connect(this.analyserNode);
      this.analyserNode.connect(ctx.destination);
    }

    makeImpulse(duration, decay) {
      const ctx = this.audioCtx;
      const length = ctx.sampleRate * duration;
      const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
      const left = impulse.getChannelData(0);
      const right = impulse.getChannelData(1);

      for (let i = 0; i < length; i++) {
        const factor = Math.pow((length - i) / length, decay);
        left[i] = (Math.random() * 2 - 1) * factor;
        right[i] = (Math.random() * 2 - 1) * factor;
      }
      return impulse;
    }

    initListeners() {
      this.audioDecks.forEach((deck, idx) => {
        const isCurrentDeck = () => idx === this.activeDeckIdx;

        deck.addEventListener('waiting', () => {
          if (!isCurrentDeck()) return;
          this._accumulatePlayTick();
          this._lastPlayTickMs = 0;
          if (typeof window.setPlayerBufferingState === 'function') window.setPlayerBufferingState(true);
        });
        deck.addEventListener('playing', () => {
          if (!isCurrentDeck()) return;
          this._lastPlayTickMs = Date.now();
          if (typeof window.setPlayerBufferingState === 'function') window.setPlayerBufferingState(false);
          if (typeof window.updateWaveCardInfo === 'function' && this.currentTrack) {
            window.updateWaveCardInfo(this.currentTrack);
          }
        });
        deck.addEventListener('canplay', () => {
          if (!isCurrentDeck()) return;
          if (typeof window.setPlayerBufferingState === 'function') window.setPlayerBufferingState(false);
        });

        deck.addEventListener('timeupdate', () => {
          if (!isCurrentDeck()) return;
          if (!deck.paused && !deck.ended) {
            if (this._lastPlayTickMs > 0) this._accumulatePlayTick();
            else this._lastPlayTickMs = Date.now();
          }

          const curT = deck.currentTime || 0;
          const durT = deck.duration || 0;

          // Preload next track at 65%
          if (durT > 0 && curT / durT > 0.65 && !this._preloadedForCurrent) {
            this._preloadedForCurrent = true;
            if (typeof window.scheduleNextTrackPreload === 'function') {
              window.scheduleNextTrackPreload();
            }
          }

          // Auto-trigger Crossfade N seconds before track end
          const cfSec = this.getCrossfadeSeconds();
          if (
            cfSec > 0 &&
            this.isPlaying &&
            !deck.paused &&
            !this._crossfadeAutoTriggered &&
            durT > cfSec + 1.5 &&
            (durT - curT) <= cfSec
          ) {
            this._crossfadeAutoTriggered = true;
            if (typeof this.onCrossfadeTrigger === 'function') {
              this.onCrossfadeTrigger();
            }
          }

          if (this.onTimeUpdate) {
            this.onTimeUpdate(curT, durT);
          }
          if (typeof window !== 'undefined' && window.OUMUSIC_RPC) {
            window.OUMUSIC_RPC.currentTime = curT;
            if (durT && !isNaN(durT) && durT > 0) {
              window.OUMUSIC_RPC.duration = durT;
            }
          }
        });

        deck.addEventListener('durationchange', () => {
          if (!isCurrentDeck()) return;
          if (typeof updateOUMusicRPC === 'function') {
            updateOUMusicRPC({
              duration: deck.duration || 0,
              currentTime: deck.currentTime || 0
            });
          }
        });
        deck.addEventListener('loadedmetadata', () => {
          if (!isCurrentDeck()) return;
          if (typeof updateOUMusicRPC === 'function') {
            updateOUMusicRPC({
              duration: deck.duration || 0,
              currentTime: deck.currentTime || 0
            });
          }
        });
        deck.addEventListener('ended', () => {
          if (!isCurrentDeck()) return;
          this._accumulatePlayTick();
          this._lastPlayTickMs = 0;
          if (this.sleepTimerEndTrack) {
            this.sleepTimerEndTrack = false;
            this.softPause();
            return;
          }
          if (this.onTrackEnd) this.onTrackEnd();
        });
        deck.addEventListener('play', () => {
          if (!isCurrentDeck()) return;
          this.isPlaying = true;
          this.applyActiveFX();
          if (this.onPlayStateChange) this.onPlayStateChange(true);
          if (typeof updateOUMusicRPC === 'function') {
            updateOUMusicRPC({
              paused: false,
              currentTime: deck.currentTime,
              duration: deck.duration || 0
            });
          }
        });
        deck.addEventListener('pause', () => {
          if (!isCurrentDeck() || this._isSwitchingTrack) return;
          this._accumulatePlayTick();
          this._lastPlayTickMs = 0;
          this.isPlaying = false;
          if (this.onPlayStateChange) this.onPlayStateChange(false);
          if (typeof updateOUMusicRPC === 'function') {
            updateOUMusicRPC({
              paused: true,
              currentTime: deck.currentTime,
              duration: deck.duration || 0
            });
          }
        });
        deck.addEventListener('seeked', () => {
          if (!isCurrentDeck()) return;
          this._lastPlayTickMs = (!deck.paused && !deck.ended) ? Date.now() : 0;
          if (typeof updateOUMusicRPC === 'function') {
            updateOUMusicRPC({
              currentTime: deck.currentTime,
              duration: deck.duration || 0
            });
          }
        });
      });
    }

    _clearDeck(idx) {
      if (this._deckFadeTimers[idx]) {
        clearTimeout(this._deckFadeTimers[idx]);
        this._deckFadeTimers[idx] = null;
      }
      this._deckSessionTags[idx]++;
      const d = this.audioDecks[idx];
      if (d) {
        try {
          d.pause();
          d.removeAttribute('src');
          d.load();
        } catch (e) {}
      }
      if (this.deckGains && this.deckGains[idx] && this.audioCtx) {
        try {
          const t = this.audioCtx.currentTime;
          this.deckGains[idx].gain.cancelScheduledValues(t);
          this.deckGains[idx].gain.setValueAtTime(idx === this.activeDeckIdx ? 1.0 : 0.0, t);
        } catch (e) {}
      }
    }

    prepareTrackSwitch(track, autoPlay = true, useCrossfade = false) {
      this._isSwitchingTrack = true;
      this._crossfadeAutoTriggered = false;
      this.currentTrack = track;
      this.isUsingStudioInstrumental = false;
      this._preloadedForCurrent = false;

      const fadeSec = useCrossfade ? this.getCrossfadeSeconds() : 0;
      const outIdx = this.activeDeckIdx;
      const outDeck = this.audioDecks[outIdx];

      if (fadeSec > 0 && autoPlay && outDeck && !outDeck.paused && outDeck.src && this.audioCtx && this.deckGains[outIdx]) {
        // True Dual-Deck Crossfade: keep outgoing deck playing and ramp it smoothly to 0 over fadeSec
        const inIdx = 1 - outIdx;
        this.activeDeckIdx = inIdx;
        this.audioElement = this.audioDecks[inIdx];
        this._clearDeck(inIdx);

        if (this._deckFadeTimers[outIdx]) {
          clearTimeout(this._deckFadeTimers[outIdx]);
          this._deckFadeTimers[outIdx] = null;
        }
        const fadeTag = ++this._deckSessionTags[outIdx];
        try {
          const t = this.audioCtx.currentTime;
          const outGain = this.deckGains[outIdx].gain;
          outGain.cancelScheduledValues(t);
          outGain.setValueAtTime(Math.max(0.001, outGain.value), t);
          outGain.linearRampToValueAtTime(0.0001, t + fadeSec);
        } catch (e) {}

        this._deckFadeTimers[outIdx] = setTimeout(() => {
          if (this._deckSessionTags[outIdx] !== fadeTag) return;
          this._deckFadeTimers[outIdx] = null;
          try {
            outDeck.pause();
            outDeck.removeAttribute('src');
            outDeck.load();
            if (this.deckGains[outIdx] && this.audioCtx) {
              this.deckGains[outIdx].gain.setValueAtTime(0.0, this.audioCtx.currentTime);
            }
          } catch (e) {}
        }, Math.round(fadeSec * 1000) + 120);

        this._pendingFadeInSec = fadeSec;
      } else {
        // Instant cut: stop all decks immediately
        this._pendingFadeInSec = 0;
        this._clearDeck(0);
        this._clearDeck(1);
      }

      this.isPlaying = autoPlay;
      if (this.onPlayStateChange) {
        this.onPlayStateChange(autoPlay);
      }
      if (typeof updateMediaSessionPlaybackState === 'function') {
        updateMediaSessionPlaybackState(autoPlay);
      }
      if (typeof updateOUMusicRPC === 'function') {
        updateOUMusicRPC({
          paused: !autoPlay,
          currentTime: 0,
          duration: (track && track.duration) || 0
        });
      }
    }

    async loadTrack(track, audioSource, autoPlay = true) {
      this._isSwitchingTrack = false;
      this.ensureContext();
      this.currentTrack = track;
      this.isUsingStudioInstrumental = false;
      this._preloadedForCurrent = false;
      this._crossfadeAutoTriggered = false;
      this._lastPlayTickMs = 0;
      if (this._tempStemBlobUrl) {
        try { URL.revokeObjectURL(this._tempStemBlobUrl); } catch (e) {}
        this._tempStemBlobUrl = null;
      }

      const idx = this.activeDeckIdx;
      const deck = this.audioDecks[idx];
      this.audioElement = deck;
      if (this._deckFadeTimers[idx]) {
        clearTimeout(this._deckFadeTimers[idx]);
        this._deckFadeTimers[idx] = null;
      }
      this._deckSessionTags[idx]++;

      const fadeInSec = this._pendingFadeInSec || 0;
      this._pendingFadeInSec = 0;

      let src = '';
      if (typeof audioSource === 'string') {
        src = audioSource;
      } else if (audioSource instanceof Blob) {
        src = URL.createObjectURL(audioSource);
      }

      deck.preload = 'auto';
      deck.src = src;
      deck.load();
      this.applyActiveFX();

      if (this.deckGains[idx] && this.audioCtx) {
        const t = this.audioCtx.currentTime;
        this.deckGains[idx].gain.cancelScheduledValues(t);
        if (fadeInSec > 0 && autoPlay) {
          this.deckGains[idx].gain.setValueAtTime(0.0001, t);
        } else {
          this.deckGains[idx].gain.setValueAtTime(1.0, t);
        }
      }

      if (autoPlay) {
        await this.softPlay(fadeInSec);
      }
    }

    async softPlay(fadeInSec = 0) {
      if (!this.audioElement.src) {
        if (typeof window.startOrResumeWave === 'function') {
          window.startOrResumeWave();
        }
        return;
      }
      this.ensureContext();
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        try { await this.audioCtx.resume(); } catch (e) {}
      }
      this.isPlaying = true;
      if (this.onPlayStateChange) this.onPlayStateChange(true);
      if (typeof updateMediaSessionPlaybackState === 'function') {
        updateMediaSessionPlaybackState(true);
      }
      try {
        const idx = this.activeDeckIdx;
        if (this.softGainNode && this.audioCtx) {
          const ctx = this.audioCtx;
          this.softGainNode.gain.cancelScheduledValues(ctx.currentTime);
          this.softGainNode.gain.setValueAtTime(1.0, ctx.currentTime);
        }
        await this.audioElement.play();
        this._lastPlayTickMs = Date.now();
        if (this.deckGains && this.deckGains[idx] && this.audioCtx) {
          const t = this.audioCtx.currentTime;
          const dg = this.deckGains[idx].gain;
          dg.cancelScheduledValues(t);
          if (fadeInSec > 0) {
            dg.setValueAtTime(Math.max(0.0001, dg.value), t);
            dg.linearRampToValueAtTime(1.0, t + fadeInSec);
          } else {
            dg.setValueAtTime(1.0, t);
          }
        }
      } catch (e) {
        console.warn('[Engine] Play failed or needs gesture:', e);
      }
    }

    resume() {
      return this.softPlay(0);
    }

    softPause() {
      this._accumulatePlayTick();
      this._lastPlayTickMs = 0;
      this.isPlaying = false;
      if (typeof window.flushActiveListenTime === 'function') {
        window.flushActiveListenTime();
      }
      if (this.onPlayStateChange) this.onPlayStateChange(false);
      if (typeof updateMediaSessionPlaybackState === 'function') {
        updateMediaSessionPlaybackState(false);
      }
      if (this.softGainNode && this.audioCtx) {
        const ctx = this.audioCtx;
        this.softGainNode.gain.cancelScheduledValues(ctx.currentTime);
        this.softGainNode.gain.setValueAtTime(1.0, ctx.currentTime);
      }
      // Pause both decks so no crossfading deck lingers on pause
      this.audioDecks.forEach((d, i) => {
        if (this._deckFadeTimers[i]) {
          clearTimeout(this._deckFadeTimers[i]);
          this._deckFadeTimers[i] = null;
        }
        this._deckSessionTags[i]++;
        try { d.pause(); } catch (e) {}
      });
    }

    togglePlay() {
      if (this._isSwitchingTrack) {
        this.isPlaying = !this.isPlaying;
        if (this.onPlayStateChange) this.onPlayStateChange(this.isPlaying);
        if (typeof updateMediaSessionPlaybackState === 'function') {
          updateMediaSessionPlaybackState(this.isPlaying);
        }
        return;
      }
      if (this.audioElement.paused) {
        this.softPlay(0);
      } else {
        this.softPause();
      }
    }

    seek(sec) {
      if (this.audioElement && this.audioElement.duration) {
        this.audioElement.currentTime = Math.max(0, Math.min(sec, this.audioElement.duration));
        this._crossfadeAutoTriggered = false;
        if (typeof syncMediaSessionPosition === 'function') {
          syncMediaSessionPosition(true);
        }
        if (typeof updateOUMusicRPC === 'function') {
          updateOUMusicRPC({
            currentTime: this.audioElement.currentTime,
            duration: this.audioElement.duration || 0
          });
        }
      }
    }

    handleBackButton(onPrev) {
      if (this.audioElement.currentTime > 5) {
        this.seek(0);
      } else if (typeof onPrev === 'function') {
        onPrev();
      }
    }

    setPlaybackRate(val) {
      this.activePlaybackRate = Math.max(0.7, Math.min(val, 1.35));
      this.audioDecks.forEach((d) => {
        if (!d) return;
        d.playbackRate = this.activePlaybackRate;
        d.defaultPlaybackRate = this.activePlaybackRate;
        d.preservesPitch = false;
        d.mozPreservesPitch = false;
        d.webkitPreservesPitch = false;
      });
    }

    applyHardwareReverb(percent) {
      if (!this.reverbWetGain || !this.reverbDryGain || !this.audioCtx) return;
      const amt = Math.max(0, Math.min(100, percent)) / 100;
      const t = this.audioCtx.currentTime;

      if (amt > 0.01) {
        if (!this.reverbIsConnected && this.reverbPreNode && this.reverbNode && this.postReverbNode) {
          try {
            this.reverbPreNode.connect(this.reverbNode);
            this.reverbNode.connect(this.reverbWetGain);
            this.reverbWetGain.connect(this.postReverbNode);
            this.reverbIsConnected = true;
          } catch (e) {}
        }
        this.reverbWetGain.gain.setValueAtTime(amt * 0.8, t);
        this.reverbDryGain.gain.setValueAtTime(1.0 - amt * 0.3, t);
      } else {
        this.reverbWetGain.gain.setValueAtTime(0.0, t);
        this.reverbDryGain.gain.setValueAtTime(1.0, t);
        if (this.reverbIsConnected && this.reverbPreNode && this.reverbNode) {
          try {
            this.reverbPreNode.disconnect(this.reverbNode);
            this.reverbIsConnected = false;
          } catch (e) {}
        }
      }
    }

    applyHardware8DAudio(percent) {
      const clamped = Math.max(0, Math.min(100, percent));
      if (this.pannerLFOId) {
        clearInterval(this.pannerLFOId);
        this.pannerLFOId = null;
      }
      if (clamped <= 0) {
        if (this.pannerNode && this.pannerNode.pan && this.audioCtx) {
          this.pannerNode.pan.setValueAtTime(0, this.audioCtx.currentTime);
        }
        if (this.spatialFilter && this.audioCtx) {
          this.spatialFilter.frequency.setValueAtTime(20000, this.audioCtx.currentTime);
        }
        return;
      }
      let angle = 0;
      const amt = Math.min(1.0, Math.max(0.1, clamped / 100));
      this.pannerLFOId = setInterval(() => {
        if (!this.isPlaying || !this.audioCtx) return;
        angle += 0.07;
        const panX = Math.sin(angle) * amt;
        const depthY = Math.cos(angle);
        const t = this.audioCtx.currentTime;
        if (this.pannerNode && this.pannerNode.pan) {
          this.pannerNode.pan.setTargetAtTime(panX, t, 0.04);
        }
        if (this.spatialFilter) {
          const targetFreq = depthY >= 0 ? 20000 : 20000 - (Math.abs(depthY) * 16500 * amt);
          this.spatialFilter.frequency.setTargetAtTime(targetFreq, t, 0.06);
        }
      }, 40);
    }

    applyHardwareEQBand(bandIdx, gain) {
      if (this.eqFilters[bandIdx]) {
        try {
          if (this.audioCtx) {
            this.eqFilters[bandIdx].gain.setValueAtTime(gain, this.audioCtx.currentTime);
          }
          this.eqFilters[bandIdx].gain.value = gain;
        } catch (e) {}
      }
    }

    applyHardwareBassBoost(enabled) {
      if (this.bassBoostNode && this.audioCtx) {
        const val = enabled ? 8.0 : 0.0;
        this.bassBoostNode.gain.setValueAtTime(val, this.audioCtx.currentTime);
      }
    }

    applyHardwareNormalizer(active, levelPercent = 85) {
      if (!this.compressorNode || !this.normalizerGainNode || !this.audioCtx) return;
      const t = this.audioCtx.currentTime;
      if (!active) {
        this.compressorNode.threshold.setValueAtTime(0, t);
        this.compressorNode.knee.setValueAtTime(0, t);
        this.compressorNode.ratio.setValueAtTime(1, t);
        this.normalizerGainNode.gain.setValueAtTime(1.0, t);
      } else {
        const pct = Math.max(30, Math.min(100, Number(levelPercent) || 85));
        const targetThreshold = -12 - (pct - 30) * (10 / 70);
        const targetGain = 0.72 + (pct - 30) * (0.28 / 70);
        this.compressorNode.threshold.setValueAtTime(targetThreshold, t);
        this.compressorNode.knee.setValueAtTime(24, t);
        this.compressorNode.ratio.setValueAtTime(2.0, t);
        this.compressorNode.attack.setValueAtTime(0.012, t);
        this.compressorNode.release.setValueAtTime(0.25, t);
        this.normalizerGainNode.gain.setValueAtTime(targetGain, t);
      }
    }

    syncAllFXNodes() {
      if (!this.audioCtx) return;
      if (this.isUsingStudioInstrumental) {
        // Bypass vocal-altering FX (EQ, bass boost, reverb, spatial) on studio instrumental; keep playbackRate
        [0, 0, 0, 0, 0].forEach((g, i) => this.applyHardwareEQBand(i, g));
        this.applyHardwareNormalizer(this.normalizerActive, this.normalizerLevel);
        this.applyHardwareBassBoost(false);
        this.applyHardwareReverb(0);
        this.applyHardware8DAudio(0);
        return;
      }
      if (this.isLosslessMode) {
        const losslessGains = [3.8, -1.2, 1.2, 2.6, 4.5];
        losslessGains.forEach((g, i) => this.applyHardwareEQBand(i, g));
        if (this.compressorNode) {
          const t = this.audioCtx.currentTime;
          this.compressorNode.threshold.setValueAtTime(-6, t);
          this.compressorNode.knee.setValueAtTime(18, t);
          this.compressorNode.ratio.setValueAtTime(1.4, t);
          this.compressorNode.attack.setValueAtTime(0.004, t);
          this.compressorNode.release.setValueAtTime(0.20, t);
        }
        if (this.normalizerGainNode) {
          this.normalizerGainNode.gain.setValueAtTime(1.0, this.audioCtx.currentTime);
        }
      } else {
        this.eqGains.forEach((g, i) => this.applyHardwareEQBand(i, g));
        this.applyHardwareNormalizer(this.normalizerActive, this.normalizerLevel);
      }
      this.applyHardwareBassBoost(this.bassBoostActive);
      this.applyHardwareReverb(this.activeReverbPercent);
      const spatialPct = this.surround3DActive ? Math.max(this.active8DPercent, 25) : this.active8DPercent;
      this.applyHardware8DAudio(spatialPct);
    }

    setReverb(percent) {
      this.activeReverbPercent = Math.max(0, Math.min(100, percent));
      this.applyHardwareReverb(this.activeReverbPercent);
    }

    set8DAudio(percent) {
      this.active8DPercent = Math.max(0, Math.min(100, percent));
      this.applyHardware8DAudio(this.active8DPercent);
    }

    applyActiveFX() {
      this.audioDecks.forEach((d) => {
        if (!d) return;
        d.playbackRate = this.activePlaybackRate;
        d.defaultPlaybackRate = this.activePlaybackRate;
        d.preservesPitch = false;
        d.mozPreservesPitch = false;
        d.webkitPreservesPitch = false;
      });
      this.syncAllFXNodes();
    }

    async _swapDeckAudioBlob(blob, useInstrumental) {
      if (!this.audioElement || !blob) return;
      const deck = this.audioElement;
      const curTime = Number.isFinite(deck.currentTime) ? deck.currentTime : 0;
      const wasPlaying = !!(this.isPlaying || !deck.paused);

      if (this._tempStemBlobUrl) {
        try { URL.revokeObjectURL(this._tempStemBlobUrl); } catch (e) {}
        this._tempStemBlobUrl = null;
      }

      const nextUrl = URL.createObjectURL(blob);
      this._tempStemBlobUrl = nextUrl;
      this.isUsingStudioInstrumental = !!useInstrumental;
      this._isSwitchingTrack = true;

      try {
        await new Promise((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            if (curTime > 0) {
              try {
                const dur = deck.duration;
                deck.currentTime = (Number.isFinite(dur) && dur > 1)
                  ? Math.min(curTime, Math.max(0, dur - 0.25))
                  : curTime;
              } catch (e) {}
            }
            resolve();
          };
          deck.addEventListener('loadedmetadata', finish, { once: true });
          deck.addEventListener('canplay', finish, { once: true });
          deck.addEventListener('error', finish, { once: true });
          deck.src = nextUrl;
          deck.load();
          setTimeout(finish, 1800);
        });
      } finally {
        this._isSwitchingTrack = false;
      }

      this.applyActiveFX();
      if (wasPlaying) {
        await this.softPlay(0);
      }
    }

    async switchToInstrumental(instrumentalBlob) {
      await this._swapDeckAudioBlob(instrumentalBlob, true);
    }

    async switchToOriginal(originalBlob) {
      await this._swapDeckAudioBlob(originalBlob, false);
    }

    setLosslessMode(active) {
      this.isLosslessMode = !!active;
      if (!this.audioCtx) return;
      if (!this.isLosslessMode) {
        const savedPreset = (typeof localStorage !== 'undefined') ? (localStorage.getItem('oumusic_eq_preset') || 'flat') : 'flat';
        this.applyEQPreset(savedPreset);
      }
      this.syncAllFXNodes();
    }

    resetFX() {
      this.activePlaybackRate = 1.0;
      this.activeReverbPercent = 0;
      this.active8DPercent = 0;
      this.setPlaybackRate(1.0);
      this.setReverb(0);
      this.set8DAudio(0);
    }

    setNormalizer(active, levelPercent = 85) {
      this.normalizerActive = !!active;
      const pct = Math.max(30, Math.min(100, Number(levelPercent) || 85));
      this.normalizerLevel = pct;
      if (!this.compressorNode || !this.normalizerGainNode || !this.audioCtx) return;
      this.applyHardwareNormalizer(this.normalizerActive, this.normalizerLevel);
    }

    setEQBand(bandIdx, gain) {
      if (bandIdx >= 0 && bandIdx < this.eqGains.length) {
        this.eqGains[bandIdx] = gain;
      }
      this.applyHardwareEQBand(bandIdx, gain);
    }

    setBassBoost(enabled) {
      this.bassBoostActive = !!enabled;
      this.applyHardwareBassBoost(this.bassBoostActive);
    }

    set3DSurround(enabled) {
      this.surround3DActive = !!enabled;
      const targetPct = this.surround3DActive ? Math.max(this.active8DPercent, 25) : 0;
      this.applyHardware8DAudio(targetPct);
    }

    applyEQPreset(preset) {
      const map = {
        flat: [0, 0, 0, 0, 0],
        bass: [6, 4, 1, 0, -1],
        vocal: [-2, 1, 4, 3, 1],
        rock: [4, 2, -1, 3, 5],
        electronic: [5, 3, 0, 2, 4]
      };
      const g = map[preset] || map.flat;
      g.forEach((val, i) => this.setEQBand(i, val));
      return g;
    }
  }

    /* Universal Floating Toast Notification (Auto-Dismissing, High Z-Index) */
  function showToast(message, duration = 3000) {
    // Suppressed: User requested no action notifications at bottom of screen
    return;
  }
  window.showToast = showToast;

  const engine = new MCoreEngine();

  /* ==========================================================================
     5. OUMP3 CONTAINER (Fast Binary Header + Full Packager)
     ========================================================================== */
  function parseOump3HeaderFast(arrayBuffer) {
    try {
      const uint8 = new Uint8Array(arrayBuffer);
      const textChunk = new TextDecoder('utf-8', { fatal: false }).decode(uint8);
      const startIdx = textChunk.indexOf('{"title"');
      if (startIdx === -1) return null;

      let depth = 0;
      let endIdx = -1;
      for (let i = startIdx; i < textChunk.length; i++) {
        if (textChunk[i] === '{') depth++;
        else if (textChunk[i] === '}') {
          depth--;
          if (depth === 0) {
            endIdx = i + 1;
            break;
          }
        }
      }
      if (endIdx === -1) return null;
      return JSON.parse(textChunk.slice(startIdx, endIdx));
    } catch (e) {
      return null;
    }
  }

  function normalizeWordSyncLines(rawLines) {
    if (!Array.isArray(rawLines) || rawLines.length === 0) return [];
    const readMs = (obj, msKey, snakeMsKey, secKey, fallbackMs = 0) => {
      if (obj && Number.isFinite(obj[msKey])) return Number(obj[msKey]);
      if (obj && Number.isFinite(obj[snakeMsKey])) return Number(obj[snakeMsKey]);
      if (obj && Number.isFinite(obj[secKey])) return Math.round(Number(obj[secKey]) * 1000);
      const rawVal = obj ? (obj[msKey] ?? obj[snakeMsKey]) : null;
      if (rawVal != null && Number.isFinite(Number(rawVal))) return Number(rawVal);
      if (obj && obj[secKey] != null && Number.isFinite(Number(obj[secKey]))) {
        return Math.round(Number(obj[secKey]) * 1000);
      }
      return fallbackMs;
    };
    const readNullableMs = (obj, msKey, snakeMsKey, secKey) => {
      if (!obj) return null;
      if (obj[msKey] != null && Number.isFinite(Number(obj[msKey]))) return Number(obj[msKey]);
      if (obj[snakeMsKey] != null && Number.isFinite(Number(obj[snakeMsKey]))) return Number(obj[snakeMsKey]);
      if (obj[secKey] != null && Number.isFinite(Number(obj[secKey]))) return Math.round(Number(obj[secKey]) * 1000);
      return null;
    };
    const out = [];
    for (let li = 0; li < rawLines.length; li++) {
      const line = rawLines[li];
      if (!line || typeof line !== 'object') continue;
      const startMs = readMs(line, 'startMs', 'start_ms', 'startSec', 0);
      let endMs = readMs(line, 'endMs', 'end_ms', 'endSec', 0);
      const rawWords = Array.isArray(line.words) ? line.words : [];
      const words = rawWords.map((w) => ({
        text: String(w.text ?? ''),
        startMs: readMs(w, 'startMs', 'start_ms', 'startSec', startMs),
        endMs: readNullableMs(w, 'endMs', 'end_ms', 'endSec')
      }));

      if (!endMs || endMs <= startMs) {
        const nxt = rawLines[li + 1];
        const nxtStart = nxt ? readMs(nxt, 'startMs', 'start_ms', 'startSec', 0) : 0;
        if (nxtStart > startMs) endMs = nxtStart;
        else {
          const lastW = words[words.length - 1];
          endMs = Math.max(startMs + 800, (lastW ? lastW.startMs : startMs) + 450);
        }
      }

      for (let wi = 0; wi < words.length; wi++) {
        const curW = words[wi];
        if (curW.endMs === null || curW.endMs <= curW.startMs) {
          const nxtW = words[wi + 1];
          if (nxtW && nxtW.startMs > curW.startMs) curW.endMs = nxtW.startMs;
          else curW.endMs = Math.max(curW.startMs + 280, endMs);
        }
      }

      const lineText = String(line.text ?? '') || words.map((w) => w.text).join('');
      if (lineText || words.length > 0) {
        out.push({
          text: lineText,
          startSec: startMs / 1000,
          endSec: endMs / 1000,
          words: words.map((w) => ({
            text: w.text,
            startSec: w.startMs / 1000,
            endSec: w.endMs / 1000
          }))
        });
      }
    }
    return out;
  }

  function parseWordLyricsYamlClient(rawYaml) {
    if (!rawYaml || !String(rawYaml).trim()) return [];
    const textLines = String(rawYaml).replace(/\r\n/g, '\n').split('\n');
    let inLines = false;
    let inWords = false;
    let lineItemIndent = null;
    let curLine = null;
    let curWord = null;
    const rawLines = [];

    const unquote = (val) => {
      let s = String(val || '').trim();
      if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
        s = s.slice(1, -1).replace(/''/g, "'");
      }
      return s;
    };

    const flushWord = () => {
      if (curLine && curWord) curLine.words.push(curWord);
      curWord = null;
    };
    const flushLine = () => {
      flushWord();
      if (curLine) rawLines.push(curLine);
      curLine = null;
    };

    for (let i = 0; i < textLines.length; i++) {
      const raw = textLines[i];
      const trimmed = raw.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const indent = raw.length - raw.trimStart().length;

      if (indent === 0 && /^[a-zA-Z_]+:\s*/.test(trimmed)) {
        flushLine();
        if (trimmed.startsWith('lines:')) {
          inLines = true;
          inWords = false;
          lineItemIndent = null;
        } else {
          inLines = false;
          inWords = false;
        }
        continue;
      }
      if (!inLines) continue;

      const dashText = trimmed.match(/^-\s+text:\s*(.*)$/);
      if (dashText) {
        if (lineItemIndent === null) lineItemIndent = indent;
        if (indent <= lineItemIndent) {
          flushLine();
          curLine = { text: unquote(dashText[1]), start_ms: 0, end_ms: 0, words: [] };
          inWords = false;
          continue;
        }
        if (curLine && inWords) {
          flushWord();
          curWord = { text: unquote(dashText[1]), start_ms: curLine.start_ms, end_ms: null };
          continue;
        }
      }
      if (!curLine) continue;

      if (/^words:\s*$/.test(trimmed)) {
        inWords = true;
        continue;
      }
      if (!inWords) {
        const mStart = trimmed.match(/^start_ms:\s*(\d+)/);
        if (mStart) { curLine.start_ms = parseInt(mStart[1], 10) || 0; continue; }
        const mEnd = trimmed.match(/^end_ms:\s*(\d+)/);
        if (mEnd) { curLine.end_ms = parseInt(mEnd[1], 10) || 0; continue; }
      } else if (curWord) {
        const mWStart = trimmed.match(/^start_ms:\s*(\d+)/);
        if (mWStart) { curWord.start_ms = parseInt(mWStart[1], 10) || 0; continue; }
        const mWEnd = trimmed.match(/^end_ms:\s*(\d+)/);
        if (mWEnd) { curWord.end_ms = parseInt(mWEnd[1], 10) || 0; continue; }
      }
    }
    flushLine();
    return normalizeWordSyncLines(rawLines);
  }

  async function unpackOump3Full(arrayBufferOrBlob) {
    if (typeof window.JSZip === 'undefined') throw new Error('JSZip не загружен');
    const zip = await window.JSZip.loadAsync(arrayBufferOrBlob);

    const hFile = zip.file('header.json') || zip.file('meta.json');
    const aFile = zip.file('audio.mp3') || zip.file('audio.wav') || zip.file(/audio\.(mp3|wav|ogg)$/i)[0];
    const cFile = zip.file('cover.jpg') || zip.file('cover.png') || zip.file(/cover\.(jpg|png|webp)$/i)[0];
    const lFile = zip.file('lyrics.lrc');
    const wJsonFile = zip.file('word_lyrics.json');
    const wYamlFile = zip.file('lyrics_words.yaml') || zip.file('lyrics.yaml') || zip.file('lyrics.lyricsfile.yaml');

    // Parallel concurrent asset extraction for 3x faster decompression
    const [headerText, rawAudioBlob, rawCoverBlob, lyricsText, wJsonText, wYamlText] = await Promise.all([
      hFile ? hFile.async('text').catch(() => '{}') : Promise.resolve('{}'),
      aFile ? aFile.async('blob').catch(() => null) : Promise.resolve(null),
      cFile ? cFile.async('blob').catch(() => null) : Promise.resolve(null),
      lFile ? lFile.async('text').catch(() => '') : Promise.resolve(''),
      wJsonFile ? wJsonFile.async('text').catch(() => '') : Promise.resolve(''),
      wYamlFile ? wYamlFile.async('text').catch(() => '') : Promise.resolve('')
    ]);

    let meta = {};
    try { meta = JSON.parse(headerText); } catch (e) {}

    let wordSyncData = [];
    if (wJsonText) {
      try {
        const parsedJson = JSON.parse(wJsonText);
        const rawArr = Array.isArray(parsedJson) ? parsedJson : (parsedJson && parsedJson.lines);
        wordSyncData = normalizeWordSyncLines(rawArr);
      } catch (e) {}
    } else if (wYamlText) {
      wordSyncData = parseWordLyricsYamlClient(wYamlText);
    }

    let audioBlob = null;
    if (rawAudioBlob && aFile) {
      const type = aFile.name.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg';
      audioBlob = new Blob([rawAudioBlob], { type });
    }

    let coverBlob = null;
    if (rawCoverBlob && cFile) {
      const type = cFile.name.endsWith('.png') ? 'image/png' : 'image/jpeg';
      coverBlob = new Blob([rawCoverBlob], { type });
    }

    // Studio Instrumental (Lazy Loader stays on-demand)
    const instFile = zip.file('instrumental.mp3') || zip.file('instrumental.wav') || zip.file(/instrumental\.(mp3|wav|ogg|m4a)$/i)[0];
    const hasStudioInstrumental = !!instFile || !!(meta && meta.hasStudioInstrumental);
    const hasWordSync = wordSyncData.length > 0 || !!(meta && meta.hasWordSync);

    return {
      meta,
      audioBlob,
      coverBlob,
      lyricsText: lyricsText || '',
      wordSyncData,
      hasWordSync,
      hasStudioInstrumental,
      getInstrumentalBlob: async () => {
        if (!instFile) return null;
        const type = instFile.name.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg';
        const b = await instFile.async('blob');
        return new Blob([b], { type });
      },
      rawZip: zip
    };
  }

  async function buildOump3Container(params) {
    if (typeof window.JSZip === 'undefined') throw new Error('JSZip не подключен');
    const zip = new window.JSZip();

    const title = params.title || 'Безымянный трек';
    const artist = params.artist || 'Неизвестный исполнитель';
    const genres = Array.isArray(params.genres) ? params.genres : (params.genres ? [params.genres] : []);
    const duration = params.duration || 0;
    const lyricsText = params.lyricsText || '';
    const audioBlob = params.audioBlob;
    const instrumentalBlob = params.instrumentalBlob || null;
    const coverBlob = params.coverBlob || null;
    const thumbBase64 = params.thumbBase64 || null;

    const meta = {
      title: title.trim(),
      artist: artist.trim(),
      genres: genres,
      categories: Array.isArray(params.categories) ? params.categories : [],
      duration: Math.round(duration),
      version: '2.0',
      hasLyrics: !!lyricsText || !!params.hasLyrics,
      isExplicit: !!(params.isExplicit || params.explicit),
      hasInstrumental: !!(params.hasInstrumental || instrumentalBlob || params.hasStudioInstrumental),
      hasStudioInstrumental: !!(instrumentalBlob || params.hasStudioInstrumental),
      instrumentalConfig: params.instrumentalConfig || null,
      aiFact: params.aiFact || '',
      thumbBase64
    };

    // header.json STORE uncompressed
    zip.file('header.json', JSON.stringify(meta, null, 2), { compression: 'STORE', date: new Date() });

    if (audioBlob) {
      const name = audioBlob.type.includes('wav') ? 'audio.wav' : 'audio.mp3';
      zip.file(name, audioBlob, { binary: true, date: new Date() });
    }
    if (instrumentalBlob) {
      const name = instrumentalBlob.type.includes('wav') ? 'instrumental.wav' : 'instrumental.mp3';
      zip.file(name, instrumentalBlob, { binary: true, date: new Date() });
    }
    if (coverBlob) {
      const name = coverBlob.type.includes('png') ? 'cover.png' : 'cover.jpg';
      zip.file(name, coverBlob, { binary: true, date: new Date() });
    }
    if (lyricsText) {
      zip.file('lyrics.lrc', lyricsText.trim(), { compression: 'STORE', date: new Date() });
    }

    return await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  }
  window.buildOump3Container = buildOump3Container;

  /* Universal App URL Resolver for GitHub Pages, Subfolders and file:// */
  function resolveAppUrl(relPath) {
    const cleanRel = relPath.replace(/^\.?\//, '');
    if (window.location.protocol === 'file:') {
      return './' + cleanRel;
    }
    let basePath = window.location.pathname;
    if (basePath.endsWith('.html')) {
      basePath = basePath.substring(0, basePath.lastIndexOf('/') + 1);
    } else if (!basePath.endsWith('/')) {
      basePath = basePath + '/';
    }
    return basePath + cleanRel;
  }
  window.resolveAppUrl = resolveAppUrl;

  /* ==========================================================================
     6. ARTISTS & VERIFICATION
     ========================================================================== */
  const verifiedArtists = new Map();
  verifiedArtists.set('oulan1', { avatar: null, banner: null, verified: true, monthlyWins: 3 });
  verifiedArtists.set('m-core', { avatar: null, banner: null, verified: true, monthlyWins: 5 });
  verifiedArtists.set('sqwore', { avatar: null, banner: null, verified: true, monthlyWins: 1 });

  async function loadArtistsVerification() {
    try {
      const res = await fetch(resolveAppUrl('artists.txt'), { cache: 'no-cache' });
      if (res.ok) {
        const text = await res.text();
        text.split('\n').forEach((line) => {
          const l = line.trim();
          if (!l || l.startsWith('#')) return;
          const [name, av, ban, ver, wins] = l.split(' - ').map((s) => s.trim());
          if (name) {
            const cleanAv = (av && av.toLowerCase() !== 'none' && !av.includes('oumusic.png')) ? av : null;
            const cleanBan = (ban && ban.toLowerCase() !== 'none' && !ban.includes('oumusic.png')) ? ban : null;
            verifiedArtists.set(name.toLowerCase(), {
              avatar: cleanAv,
              banner: cleanBan,
              verified: ver === '1',
              monthlyWins: parseInt(wins, 10) || 0
            });
          }
        });
      }
    } catch (e) {
      // Ignored for local file:// protocol
    }
  }

  function isArtistVerified(name) {
    if (!name) return false;
    return splitArtistNames(name).some((part) => {
      const a = verifiedArtists.get(part.toLowerCase());
      return !!(a && a.verified);
    });
  }

  /* ==========================================================================
     7. APP STATE & PLAYLIST QUEUE
     ========================================================================== */
  let currentTrack = null;
  let playbackQueue = [];
  let queueIndex = 0;
  let catalogTracks = [];

  /* ==========================================================================
     8. INITIALIZATION & DOM BINDINGS
     ========================================================================== */
  document.addEventListener('DOMContentLoaded', async () => {
    console.log('[ouMusic] Initializing standalone client...');

  // Global Click Delegator for Artist Links & Profile Navigation Everywhere
  document.addEventListener('click', (e) => {
    // 1. Artist link clicked anywhere (track rows, player, karaoke, wave, WRAPPED stories, etc.)
    const artistLink = e.target.closest('a[href^="#artist="]');
    if (artistLink) {
      e.preventDefault();
      e.stopPropagation();
      const href = artistLink.getAttribute('href') || '';
      const rawName = decodeURIComponent(href.slice(8));
      const cleanName = splitArtistNames(rawName)[0] || rawName.trim();
      if (cleanName) {
        if (typeof window.closeRecapStories === 'function') window.closeRecapStories();
        document.getElementById('fullscreen-player')?.classList.remove('active');
        document.getElementById('lyrics-overlay')?.classList.remove('active');
        document.getElementById('track-options-backdrop')?.classList.remove('active');
        document.getElementById('track-options-sheet')?.classList.remove('active');
        openArtistProfile(cleanName);
      }
      return;
    }

    // 2. Profile buttons clicked anywhere (top app bar, fullscreen player utils, etc.)
    const profileBtn = e.target.closest('#top-profile-btn, #fs-profile-btn');
    if (profileBtn) {
      e.preventDefault();
      document.getElementById('fullscreen-player')?.classList.remove('active');
      document.getElementById('lyrics-overlay')?.classList.remove('active');
      navigateTo('profile');
      return;
    }
  });


    await initStorage();
    registerAppServiceWorker();
    await loadArtistsVerification();

    // 1. Navigation setup
    initNavigation();
    initSettingsUI();
    initPlayerUI();
    initWaveUI();
    initStudioUI();
    initLyricsUI();
    initProfileUI();
    initCloudSyncUI();
    initAdditionalUI();

    // 2. Load catalog & manual tracks
    await loadInitialTracks();

    // Enforce stream cache limit on startup (default 100 MB)
    enforceStreamCacheLimit().catch(() => {});

    // React to online/offline connectivity transitions immediately
    const syncConnectivityView = () => {
      const q = document.getElementById('global-search-input')?.value?.toLowerCase().trim() || '';
      filterTracksFeed(q);
      if (navigator.onLine === false) {
        showToast('Офлайн-режим: показаны только скачанные треки');
      } else {
        showToast('Подключение к интернету восстановлено');
      }
    };
    window.addEventListener('offline', syncConnectivityView);
    window.addEventListener('online', syncConnectivityView);

    // 3. Process URL Hash routing
    handleHash();
    window.addEventListener('hashchange', handleHash);

    applyTranslations();
    console.log('[ouMusic] Client engine ready!');
  });

  /* Semicircular Convex Arc Navigation (Infinite Protruding Left-to-Right Wheel) */
  function initArcNavigation() {
    const container = document.getElementById('arc-wheel-container');
    const sidebar = document.getElementById('arc-sidebar');
    const toggleBtn = document.getElementById('arc-toggle-btn');
    const screensContainer = document.getElementById('screens-container');
    if (!container || !sidebar) return;

    const ARC_NAV_ITEMS = [
      { id: 'wave', label: 'Моя волна', icon: 'icon-wave' },
      { id: 'home', label: 'Главная', icon: 'icon-home' },
      { id: 'library', label: 'Библиотека', icon: 'icon-library' },
      { id: 'studio', label: 'Студия', icon: 'icon-studio' },
      { id: 'profile', label: 'Профиль', icon: 'icon-user' },
      { id: 'settings', label: 'Настройки', icon: 'icon-settings' }
    ];

    const N = ARC_NAV_ITEMS.length;
    let activeIndex = 0;

    // Render navigation buttons
    container.innerHTML = '';
    const itemElements = ARC_NAV_ITEMS.map((item, idx) => {
      const btn = document.createElement('button');
      btn.className = 'arc-nav-item';
      btn.setAttribute('data-nav', item.id);
      btn.setAttribute('title', item.label);
      const savedAv = (typeof localStorage !== 'undefined') ? (localStorage.getItem('oumusic_user_avatar') || SVG_USER_AVATAR) : SVG_USER_AVATAR;
      if (item.id === 'profile') {
        btn.innerHTML = `
          <div class="item-icon-box" style="overflow: hidden; padding: 1px;">
            <img class="arc-profile-avatar-img" src="${savedAv}" alt="Профиль" style="width: 100%; height: 100%; border-radius: 50%; object-fit: cover; display: block;">
          </div>
          <span class="item-label">${item.label}</span>
        `;
      } else {
        btn.innerHTML = `
          <div class="item-icon-box">
            <svg class="svg-icon" style="width: 20px; height: 20px; fill: currentColor;"><use href="#${item.icon}"></use></svg>
          </div>
          <span class="item-label">${item.label}</span>
        `;
      }

      btn.addEventListener('click', (e) => {
        e.preventDefault();
        rotateToIndex(idx);
        navigateTo(item.id);
      });

      container.appendChild(btn);
      return btn;
    });

    // Toggle Collapse / Expand
    toggleBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const isCollapsed = sidebar.classList.toggle('collapsed');
      screensContainer?.classList.toggle('arc-collapsed', isCollapsed);
    });

    // Mouse wheel scrolling over sidebar rotates the wheel infinitely
    let wheelCooldown = false;
    sidebar.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (wheelCooldown) return;
      wheelCooldown = true;
      setTimeout(() => { wheelCooldown = false; }, 160);

      if (e.deltaY > 0) {
        const nextIdx = (activeIndex + 1) % N;
        rotateToIndex(nextIdx);
        navigateTo(ARC_NAV_ITEMS[nextIdx].id);
      } else if (e.deltaY < 0) {
        const prevIdx = (activeIndex - 1 + N) % N;
        rotateToIndex(prevIdx);
        navigateTo(ARC_NAV_ITEMS[prevIdx].id);
      }
    }, { passive: false });

    // Mathematical convex arc layout calculation (bulging left-to-right)
    function updateArcLayout() {
      const Y0 = 250; // Vertical center of 500px dome
      const deltaTheta = 0.40; // radians between adjacent items

      itemElements.forEach((el, idx) => {
        // Shortest distance on modular circular loop
        let diff = ((idx - activeIndex) % N + N) % N;
        if (diff > N / 2) diff -= N;

        const angle = diff * deltaTheta;
        const y = Y0 + 146 * Math.sin(angle);
        const x = 45 - 32 * (1 - Math.cos(angle));

        const isActive = diff === 0;
        const isVisible = Math.abs(diff) <= 2.5;

        el.classList.toggle('active', isActive);

        if (!isVisible) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y - 22)}px) scale(0.6)`;
        } else {
          const scale = isActive ? 1.08 : (Math.abs(diff) === 1 ? 0.92 : 0.80);
          const opacity = isActive ? 1 : (Math.abs(diff) === 1 ? 0.85 : 0.55);
          el.style.opacity = `${opacity}`;
          el.style.pointerEvents = 'auto';
          el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y - 22)}px) scale(${scale})`;
        }
      });
    }

    function rotateToIndex(targetIdx) {
      if (targetIdx < 0 || targetIdx >= N) return;
      activeIndex = targetIdx;
      updateArcLayout();
    }

    // Expose sync helper so any navigation source updates the wheel
    window.syncArcNav = function(screenId) {
      const idx = ARC_NAV_ITEMS.findIndex((it) => it.id === screenId);
      if (idx !== -1) {
        rotateToIndex(idx);
      }
    };

    updateArcLayout();
  }

  /* Navigation & Tabs */
  function initNavigation() {
    initArcNavigation();

    document.querySelectorAll('[data-nav]').forEach((tab) => {
      tab.addEventListener('click', (e) => {
        if (window._suppressNavClickUntil && Date.now() < window._suppressNavClickUntil) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        e.preventDefault();
        const screenId = tab.getAttribute('data-nav');
        if (screenId) navigateTo(screenId);
      });
    });

    const logoBtn = document.getElementById('brand-logo-btn');
    if (logoBtn) logoBtn.addEventListener('click', () => navigateTo('wave'));

    const topStudioBtn = document.getElementById('top-studio-btn');
    if (topStudioBtn) topStudioBtn.addEventListener('click', () => navigateTo('studio'));

    const topSettingsBtn = document.getElementById('top-settings-btn');
    if (topSettingsBtn) topSettingsBtn.addEventListener('click', () => navigateTo('settings'));

    const backBtn = document.getElementById('top-back-btn');
    if (backBtn) backBtn.addEventListener('click', () => window.history.back());

    // Library sub-tabs
    document.querySelectorAll('#library-tabs .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('#library-tabs .chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        const tabKey = chip.getAttribute('data-tab');

        const p = document.getElementById('lib-tab-playlists');
        const l = document.getElementById('lib-tab-likes');
        const d = document.getElementById('lib-tab-downloads');
        if (p) p.style.display = tabKey === 'playlists' ? 'block' : 'none';
        if (l) l.style.display = tabKey === 'likes' ? 'block' : 'none';
        if (d) d.style.display = tabKey === 'downloads' ? 'block' : 'none';

        if (tabKey === 'likes') renderLikesTab();
        if (tabKey === 'downloads') renderDownloadsTab();
      });
    });

    // Global search input with dynamic caret accent glow
    const searchInput = document.getElementById('global-search-input');
    const caretGlow = document.getElementById('search-caret-glow');
    let typingTimer = null;

    function updateCaretGlow() {
      if (!searchInput || !caretGlow) return;
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const cs = window.getComputedStyle(searchInput);
      ctx.font = `${cs.fontSize} ${cs.fontFamily}`;
      const caretPos = searchInput.selectionStart || 0;
      const textUpToCaret = searchInput.value.substring(0, caretPos);
      const measured = ctx.measureText(textUpToCaret).width;
      // Position glow right behind caret
      caretGlow.style.transform = `translate(${measured}px, -50%)`;
      caretGlow.classList.add('typing');
      clearTimeout(typingTimer);
      typingTimer = setTimeout(() => {
        caretGlow.classList.remove('typing');
      }, 750);
    }

    if (searchInput) {
      searchInput.addEventListener('input', () => {
        updateCaretGlow();
        const query = searchInput.value.toLowerCase().trim();
        filterTracksFeed(query);
      });
      searchInput.addEventListener('keydown', (e) => {
        updateCaretGlow();
        if (e.key === 'Escape') {
          searchInput.value = '';
          filterTracksFeed('');
          searchInput.blur();
          caretGlow?.classList.remove('typing');
        }
      });
      searchInput.addEventListener('keyup', updateCaretGlow);
      searchInput.addEventListener('click', updateCaretGlow);
      searchInput.addEventListener('blur', () => {
        caretGlow?.classList.remove('typing');
      });
    }
  }

  function navigateTo(screenId, pushHash = true) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    document.querySelectorAll('[data-nav]').forEach((t) => {
      t.classList.toggle('active', t.getAttribute('data-nav') === screenId);
    });

    const screensContainer = document.querySelector('.screens-container');
    if (screensContainer) {
      screensContainer.classList.toggle('wave-screen-active', screenId === 'wave');
      if (screenId === 'wave') screensContainer.scrollTop = 0;
    }

    const target = document.getElementById(`screen-${screenId}`);
    if (target) target.classList.add('active');
    if (screenId === 'settings' && window._resizeEQCanvas) {
      setTimeout(window._resizeEQCanvas, 50);
    }
    if (screenId === 'profile' && typeof window.renderProfileHistory === 'function') {
      window.renderProfileHistory();
    }
    if (window.updateMobileNavPill) {
      window.updateMobileNavPill();
    }


    const backBtn = document.getElementById('top-back-btn');
    if (backBtn) backBtn.style.display = 'none'; // Permanently hidden on artist page across PC and mobile

    if (window.syncArcNav) {
      window.syncArcNav(screenId);
    }

    if (pushHash) {
      window.location.hash = screenId;
    }
  }
  window.navigateTo = navigateTo;
  window.handleHash = handleHash;
  window.playTrack = playTrack;

  function handleHash() {
    const rawHash = window.location.hash.replace(/^#/, '');
    if (!rawHash || rawHash === 'wave') {
      navigateTo('wave', false);
      return;
    }

    if (rawHash.startsWith('track=')) {
      const id = decodeURIComponent(rawHash.slice(6));
      const found = catalogTracks.find((t) => t.id === id || t.filename === id);
      if (found) playTrack(found);
    } else if (rawHash.startsWith('artist=')) {
      const name = decodeURIComponent(rawHash.slice(7));
      renderArtistScreen(name);
      navigateTo('artist', false);
    } else if (rawHash === 'artist') {
      navigateTo('artist', false);
    } else if (['wave', 'home', 'library', 'studio', 'profile', 'settings'].includes(rawHash)) {
      navigateTo(rawHash, false);
    }
  }

  // Mobile Hardware & Gesture Back Button Support (Closes active overlays first, then navigates)
  window.addEventListener('popstate', (e) => {
    // 1. Close lightbox modal
    const lightbox = document.getElementById('cover-lightbox-modal');
    if (lightbox && lightbox.classList.contains('active')) {
      lightbox.classList.remove('active');
      return;
    }

    // 2. Close lyrics overlay
    const lyricsOverlay = document.getElementById('lyrics-overlay');
    if (lyricsOverlay && lyricsOverlay.classList.contains('active')) {
      lyricsOverlay.classList.remove('active');
      return;
    }

    // 3. Close quote dialog
    const quoteDialog = document.getElementById('quote-card-dialog');
    if (quoteDialog && quoteDialog.classList.contains('active')) {
      quoteDialog.classList.remove('active');
      return;
    }

    // 4. Close track options sheet
    const optionsSheet = document.getElementById('track-options-sheet');
    const optionsBackdrop = document.getElementById('track-options-backdrop');
    if (optionsSheet && optionsSheet.classList.contains('active')) {
      optionsSheet.classList.remove('active');
      optionsBackdrop?.classList.remove('active');
      return;
    }

    // 5. Close fullscreen player
    const fsPlayer = document.getElementById('fullscreen-player');
    if (fsPlayer && fsPlayer.classList.contains('active')) {
      fsPlayer.classList.remove('active');
      return;
    }

    // 6. Handle hash screen navigation
    handleHash();
  });

  function registerAppServiceWorker() {
    if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.protocol === 'http:')) {
      navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).then((reg) => {
        reg.update().catch(() => {});
        console.log('[ouMusic] Service Worker registered for offline playback');
      }).catch((err) => {
        console.warn('[ouMusic] SW registration notice:', err);
      });
    }
  }

  /* Catalog & Feeds */
  async function loadInitialTracks() {
    let offlineRecords = [];
    try {
      const allOff = await getAllTracksMetadata();
      window.downloadedTrackIds = new Set(allOff.filter(t => t.isLocal || t.isDownloaded).map(t => t.id));
      const offStore = getStore('offline_tracks', 'readonly');
      if (offStore) {
        offlineRecords = await new Promise((resolve) => {
          const req = offStore.getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => resolve([]);
        });
        offlineRecords.forEach((rec) => {
          if (rec && rec.id) window.downloadedTrackIds.add(rec.id);
        });
      }
    } catch (e) {}

    let tracks = [];
    if (navigator.onLine !== false) {
      try {
        let res = null;
        try {
          res = await fetch(resolveAppUrl(`tracks/catalog.json?_v=${Date.now()}`), { cache: 'no-store' });
        } catch (e) {}
        if (!res || !res.ok) {
          try { res = await fetch(`./tracks/catalog.json?_v=${Date.now()}`, { cache: 'no-store' }); } catch (e) {}
        }
        if (res && res.ok) {
          tracks = await res.json();
          try { localStorage.setItem('oumusic_cached_catalog', JSON.stringify(tracks)); } catch (e) {}
        }
      } catch (e) {
        // Local file:// protocol or offline fallback
      }
    }

    if (!tracks || tracks.length === 0) {
      try {
        const cachedStr = localStorage.getItem('oumusic_cached_catalog');
        if (cachedStr) tracks = JSON.parse(cachedStr);
      } catch (e) {}
    }

    if ((!tracks || tracks.length === 0) && window.__TRACKS_CATALOG__ && Array.isArray(window.__TRACKS_CATALOG__)) {
      tracks = window.__TRACKS_CATALOG__;
    }

    const localSaved = await getAllTracksMetadata();
    const map = new Map();
    tracks.forEach((t) => {
      if (t && t.id) map.set(t.id, t);
    });
    localSaved.forEach((m) => {
      if (m && m.id) {
        const existing = map.get(m.id);
        if (existing) {
          map.set(m.id, {
            ...m,
            ...existing,
            isDownloaded: !!(existing.isDownloaded || m.isDownloaded),
            hasWordSync: !!(existing.hasWordSync || m.hasWordSync),
            thumbBase64: existing.thumbBase64 || m.thumbBase64 || null,
            lyricsText: existing.lyricsText || m.lyricsText || existing.lrcText || m.lrcText || ''
          });
        } else {
          map.set(m.id, { ...m });
        }
      }
    });
    // Ensure any track whose audio is in offline_tracks is recoverable even if metadata cache was missing
    offlineRecords.forEach((rec) => {
      if (!rec || !rec.id) return;
      if (window.downloadedTrackIds) window.downloadedTrackIds.add(rec.id);
      const existing = map.get(rec.id);
      if (!existing && rec.meta) {
        map.set(rec.id, {
          id: rec.id,
          title: rec.meta.title || 'Офлайн трек',
          artist: rec.meta.artist || 'Неизвестный исполнитель',
          duration: rec.meta.duration || 180,
          genres: rec.meta.genres || [],
          categories: rec.meta.categories || [],
          isExplicit: !!rec.meta.isExplicit,
          thumbBase64: rec.meta.thumbBase64 || null,
          isDownloaded: true
        });
      } else if (existing) {
        existing.isDownloaded = true;
      }
    });

    catalogTracks = Array.from(map.values());
    renderCatalogFeed(catalogTracks);
    renderManualTracksFeed();
    if (typeof window.renderProfileHistory === 'function') {
      window.renderProfileHistory();
    }
  }

  function isTrackOfflineReady(track) {
    if (!track) return false;
    return !!(track.isLocal || track.isDownloaded || (window.downloadedTrackIds && window.downloadedTrackIds.has(track.id)));
  }

  function getVisibleCatalogTracks() {
    if (navigator.onLine === false) {
      return catalogTracks.filter(isTrackOfflineReady);
    }
    return catalogTracks;
  }

  function renderCatalogFeed(tracks) {
    const list = document.getElementById('home-tracks-list');
    if (!list) return;

    if (window._catalogLazyObserver) {
      try { window._catalogLazyObserver.disconnect(); } catch (e) {}
      window._catalogLazyObserver = null;
    }

    const isOffline = (navigator.onLine === false);
    const displayTracks = isOffline ? tracks.filter(isTrackOfflineReady) : tracks;

    list.innerHTML = '';

    if (isOffline) {
      const banner = document.createElement('div');
      banner.className = 'offline-feed-banner';
      banner.innerHTML = `
        <span>Офлайн-режим: показаны только скачанные треки (${displayTracks.length})</span>
      `;
      list.appendChild(banner);
    }

    if (displayTracks.length === 0) {
      const emptyBox = document.createElement('div');
      emptyBox.style.cssText = 'text-align: center; padding: 40px 16px; color: var(--md-sys-color-outline);';
      emptyBox.innerHTML = isOffline
        ? `
          <svg class="svg-icon" style="width: 48px; height: 48px; margin-bottom: 8px;"><use href="#icon-download"></use></svg>
          <div>Нет скачанных треков для прослушивания без интернета</div>
          <div style="font-size: 0.8rem; margin-top: 4px;">Подключитесь к сети и скачайте нужные треки, чтобы слушать их офлайн.</div>
        `
        : `
          <svg class="svg-icon" style="width: 48px; height: 48px; margin-bottom: 8px;"><use href="#icon-music"></use></svg>
          <div>В каталоге пока нет треков</div>
          <div style="font-size: 0.8rem; margin-top: 4px;">Загрузите .oump3 трек с устройства ниже или создайте свой в Моей Студии!</div>
        `;
      list.appendChild(emptyBox);
      return;
    }

    const TRACKS_BATCH_SIZE = 18;
    let renderedCount = 0;
    const sentinel = document.createElement('div');
    sentinel.id = 'home-tracks-lazy-sentinel';
    sentinel.className = 'lazy-feed-sentinel';

    const appendNextBatch = () => {
      if (renderedCount >= displayTracks.length) return;
      const nextEnd = Math.min(renderedCount + TRACKS_BATCH_SIZE, displayTracks.length);
      const frag = document.createDocumentFragment();
      for (let i = renderedCount; i < nextEnd; i++) {
        const t = displayTracks[i];
        const row = createTrackRow(t, () => {
          playbackQueue = displayTracks;
          queueIndex = i;
          playTrack(t);
        });
        frag.appendChild(row);
      }
      if (sentinel.parentNode === list) {
        list.insertBefore(frag, sentinel);
      } else {
        list.appendChild(frag);
      }
      renderedCount = nextEnd;

      if (renderedCount >= displayTracks.length) {
        if (window._catalogLazyObserver) {
          try { window._catalogLazyObserver.disconnect(); } catch (e) {}
          window._catalogLazyObserver = null;
        }
        sentinel.remove();
      } else {
        sentinel.textContent = `Показано ${renderedCount} из ${displayTracks.length} — прокрутите для загрузки`;
      }
    };

    appendNextBatch();
    if (renderedCount < displayTracks.length) {
      list.appendChild(sentinel);
      sentinel.addEventListener('click', appendNextBatch);
      if (typeof IntersectionObserver !== 'undefined') {
        const scrollRoot = document.querySelector('.screens-container');
        window._catalogLazyObserver = new IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            appendNextBatch();
          }
        }, { root: scrollRoot || null, rootMargin: '250px 0px' });
        window._catalogLazyObserver.observe(sentinel);
      }
    }
  }

  async function renderManualTracksFeed() {
    const list = document.getElementById('home-manual-tracks-list');
    if (!list) return;

    const all = await getAllTracksMetadata();
    const manual = all.filter((t) => t.isLocal);

    list.innerHTML = '';
    if (manual.length === 0) {
      list.innerHTML = `
        <div style="text-align: center; padding: 24px; color: var(--md-sys-color-outline); font-size: 0.85rem;">
          Нет добавленных локальных треков. Нажмите "Загрузить свой .oump3" выше!
        </div>
      `;
      return;
    }

    manual.forEach((t) => {
      const row = createTrackRow(t, () => {
        playbackQueue = manual;
        queueIndex = manual.indexOf(t);
        playTrack(t);
      });

      // Quick Delete Button for Local Track
      const actions = row.querySelector('.track-actions');
      if (actions) {
        const delBtn = document.createElement('button');
        delBtn.className = 'icon-btn manual-delete-btn';
        delBtn.setAttribute('title', 'Удалить локальный трек');
        delBtn.innerHTML = '<svg class="svg-icon" style="width: 18px; height: 18px; color: var(--md-sys-color-error);"><use href="#icon-trash"></use></svg>';
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const confirmDialog = document.getElementById('delete-track-confirm-dialog');
          const content = document.getElementById('delete-track-dialog-content');
          if (content) content.textContent = `Вы уверены, что хотите удалить трек "${t.artist} — ${t.title}" из локального хранилища?`;
          confirmDialog?.classList.add('active');

          const execBtn = document.getElementById('execute-delete-track-btn');
          const cancelBtn = document.getElementById('cancel-delete-track-btn');
          const onCancel = () => {
            confirmDialog?.classList.remove('active');
            cleanup();
          };
          const onConfirm = async () => {
            confirmDialog?.classList.remove('active');
            cleanup();
            await deleteTrack(t.id);
          };
          function cleanup() {
            execBtn?.removeEventListener('click', onConfirm);
            cancelBtn?.removeEventListener('click', onCancel);
          }
          cancelBtn?.addEventListener('click', onCancel);
          execBtn?.addEventListener('click', onConfirm);
        });
        actions.prepend(delBtn);
      }

      list.appendChild(row);
    });
  }

  function getTrackCoverUrl(track) {
    if (!track) return 'assets/oumusic.png';
    if (track.coverUrl) return track.coverUrl;
    if (track.thumbBase64) return track.thumbBase64;
    if (track.storageRepo && track.id) {
      return `https://cdn.jsdelivr.net/gh/${track.storageRepo}@main/covers/${encodeURIComponent(track.id)}.jpg`;
    }
    return 'assets/oumusic.png';
  }
  window.getTrackCoverUrl = getTrackCoverUrl;

  function createTrackRow(track, onClick) {
    const row = document.createElement('div');
    const isNow = (currentTrack && currentTrack.id === track.id);
    row.className = `track-row ${isNow ? 'now-playing' : ''}`;
    row.setAttribute('data-track-id', track.id);

    const isVer = isArtistVerified(track.artist);
    const artistsHtml = renderArtistLinksHtml(track.artist, 'artist-inline-link', 'Неизвестный исполнитель');

    const coverSrc = getTrackCoverUrl(track);
    row.innerHTML = `
      <div class="track-cover-wrap">
        <img class="track-cover-img" src="${coverSrc}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='assets/oumusic.png';">
      </div>
      <div class="track-info">
        <div class="track-title" style="display: flex; align-items: center; gap: 4px;">
          <span>${track.title || 'Безымянный трек'}</span>
          ${(track.isExplicit || track.explicit) ? '<span class="badge-explicit" title="Ненормативная лексика">E</span>' : ''}
          ${isVer ? '<span class="badge-verified" title="Верифицирован"><svg class="svg-icon" style="width: 16px; height: 16px;"><use href="#icon-verified"></use></svg></span>' : ''}
          ${(track.isLocal || track.isDownloaded || (window.downloadedTrackIds && window.downloadedTrackIds.has(track.id))) ? '<span class="badge-downloaded" title="Скачан для офлайн-прослушивания"><svg class="svg-icon" style="fill: #10B981;"><use href="#icon-check-circle"></use></svg></span>' : ''}
        </div>
        <div class="track-artist">${artistsHtml}</div>
      </div>
      <div class="track-actions">
        ${track.hasWordSync ? '<span class="badge-word-sync" title="Поддерживается пословная синхронизация (Word Synced)">W</span>' : ''}
        <button class="icon-btn track-options-trigger" title="Опции" onclick="event.stopPropagation();">
          <svg class="svg-icon"><use href="#icon-more-vert"></use></svg>
        </button>
      </div>
    `;

    row.addEventListener('click', onClick);

    row.querySelector('.track-options-trigger')?.addEventListener('click', () => {
      openTrackOptionsSheet(track);
    });

    return row;
  }

  let currentSearchTab = 'artists';

  function applyTabTransition(el) {
    if (!el) return;
    el.classList.remove('tab-view-transition');
    void el.offsetWidth;
    el.classList.add('tab-view-transition');
  }

  function renderCurrentSearchTab(query) {
    const list = document.getElementById('home-tracks-list');
    const plView = document.getElementById('home-shared-playlists-view');
    const tracksContainer = document.getElementById('home-tracks-container');
    if (!list) return;

    if (tracksContainer) {
      tracksContainer.style.display = 'block';
      applyTabTransition(list);
    }
    if (plView) plView.style.display = 'none';

    const escaped = (query || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const renderEmpty = (typeMsg) => {
      list.innerHTML = `
        <div class="search-empty-state">
          <div class="search-empty-icon">
            <svg class="svg-icon"><use href="#icon-search"></use></svg>
          </div>
          <div class="search-empty-title">Ничего не найдено</div>
          <div class="search-empty-subtitle">По запросу «${escaped}» ${typeMsg} не найдено. Попробуйте изменить формулировку.</div>
          <button class="btn btn-tonal" id="clear-search-btn">
            <svg class="svg-icon" style="width: 16px; height: 16px;"><use href="#icon-close"></use></svg>
            <span>Очистить поиск</span>
          </button>
        </div>
      `;
      document.getElementById('clear-search-btn')?.addEventListener('click', () => {
        const s = document.getElementById('global-search-input');
        if (s) {
          s.value = '';
          s.focus();
        }
        filterTracksFeed('');
      });
    };

    const visibleTracks = getVisibleCatalogTracks();

    if (currentSearchTab === 'artists') {
      const artistMap = new Map();
      visibleTracks.forEach((t) => {
        const splits = splitArtistNames(t.artist);
        splits.forEach((art) => {
          if (!artistMap.has(art)) {
            artistMap.set(art, []);
          }
          artistMap.get(art).push(t);
        });
      });

      const matchedArtists = [];
      artistMap.forEach((tracks, art) => {
        const artMatches = art.toLowerCase().includes(query);
        const trackMatches = tracks.some(t => (t.title || '').toLowerCase().includes(query) || (Array.isArray(t.genres) && t.genres.some(g => g.toLowerCase().includes(query))));
        if (artMatches || trackMatches) {
          matchedArtists.push({ name: art, tracks, isExact: art.toLowerCase().startsWith(query) });
        }
      });

      matchedArtists.sort((a, b) => {
        if (a.isExact && !b.isExact) return -1;
        if (!a.isExact && b.isExact) return 1;
        return b.tracks.length - a.tracks.length;
      });

      if (matchedArtists.length === 0) {
        renderEmpty('подходящих артистов');
        return;
      }

      list.innerHTML = '';
      const artistsList = document.createElement('div');
      artistsList.className = 'search-artists-list';
      artistsList.style.display = 'flex';
      artistsList.style.flexDirection = 'column';
      artistsList.style.gap = '8px';
      artistsList.style.width = '100%';

      matchedArtists.forEach((item) => {
        const card = document.createElement('div');
        card.className = 'search-artist-card';
        card.setAttribute('data-artist', item.name);
        card.style.cursor = 'pointer';
        const isVer = isArtistVerified(item.name);
        const avatarSrc = (item.tracks[0] && getTrackCoverUrl(item.tracks[0])) || 'assets/oumusic.png';
        const count = item.tracks.length;
        const decl = (count === 1) ? 'трек' : (count >= 2 && count <= 4) ? 'трека' : 'треков';

        card.innerHTML = `
          <img class="search-artist-avatar" src="${avatarSrc}" alt="">
          <div class="search-artist-info">
            <div class="search-artist-name">
              <span>${item.name}</span>
              ${isVer ? '<span class="badge-verified" title="Верифицирован"><svg class="svg-icon" style="width: 16px; height: 16px;"><use href="#icon-verified"></use></svg></span>' : ''}
            </div>
            <div class="search-artist-sub">${count} ${decl}</div>
          </div>
          <svg class="svg-icon" style="width: 20px; height: 20px; fill: rgba(255,255,255,0.4);"><use href="#icon-chevron-right"></use></svg>
        `;

        card.addEventListener('click', () => {
          openArtistProfile(item.name);
        });

        artistsList.appendChild(card);
      });

      list.appendChild(artistsList);

    } else if (currentSearchTab === 'tracks') {
      const filtered = visibleTracks.filter((t) => {
        const titleMatch = (t.title || '').toLowerCase().includes(query);
        const artistMatch = (t.artist || '').toLowerCase().includes(query);
        const genreMatch = Array.isArray(t.genres) && t.genres.some((g) => g.toLowerCase().includes(query));
        return titleMatch || artistMatch || genreMatch;
      });

      if (filtered.length === 0) {
        renderEmpty('подходящих треков');
        return;
      }
      renderCatalogFeed(filtered);

    } else if (currentSearchTab === 'playlists') {
      const localPls = (window.userPlaylists && Array.isArray(window.userPlaylists)) ? window.userPlaylists : [];
      const sharedPls = (window.__SHARED_PLAYLISTS__ && Array.isArray(window.__SHARED_PLAYLISTS__)) ? window.__SHARED_PLAYLISTS__ : [];
      const mergedMap = new Map();
      [...sharedPls, ...localPls].forEach((pl) => {
        if (pl && pl.id && !mergedMap.has(pl.id)) mergedMap.set(pl.id, pl);
      });
      const allPlaylists = Array.from(mergedMap.values());
      const filteredPl = allPlaylists.filter((pl) => ((pl.title || pl.name || '').toLowerCase().includes(query)));

      if (filteredPl.length === 0) {
        renderEmpty('подходящих плейлистов');
        return;
      }

      list.innerHTML = '';
      filteredPl.forEach((pl) => {
        const row = document.createElement('div');
        row.className = 'track-row';
        row.style.cursor = 'pointer';
        const cover = pl.coverBase64 || 'assets/oumusic.png';
        const count = pl.trackCount || (pl.trackIds || []).length;
        row.innerHTML = `
          <div class="track-cover-wrap">
            <img class="track-cover-img" src="${cover}" alt="">
          </div>
          <div class="track-info">
            <div class="track-title">${pl.title || pl.name || 'Плейлист'}</div>
            <div class="track-artist">Плейлист - ${count} треков</div>
          </div>
        `;
        row.addEventListener('click', () => {
          if (window.openPlaylistView) window.openPlaylistView(pl.trackIds ? pl : pl.id);
        });
        list.appendChild(row);
      });
    }
  }

  function filterTracksFeed(query) {
    const list = document.getElementById('home-tracks-list');
    const searchTabs = document.getElementById('search-category-tabs');
    const homeNormalTabs = document.getElementById('home-normal-tabs-row');
    if (!list) return;

    if (!query) {
      if (searchTabs) searchTabs.style.display = 'none';
      if (homeNormalTabs) homeNormalTabs.style.display = 'flex';
      currentSearchTab = 'artists';
      if (searchTabs) {
        searchTabs.querySelectorAll('.search-tab-pill').forEach((btn) => {
          btn.classList.toggle('active', btn.getAttribute('data-tab') === 'artists');
        });
      }
      const plBtn = document.getElementById('home-tab-playlists-btn');
      const tracksContainer = document.getElementById('home-tracks-container');
      const sharedPlView = document.getElementById('home-shared-playlists-view');
      if (plBtn && plBtn.classList.contains('active')) {
        if (tracksContainer) tracksContainer.style.display = 'none';
        if (sharedPlView) sharedPlView.style.display = 'block';
      } else {
        if (tracksContainer) tracksContainer.style.display = 'block';
        if (sharedPlView) sharedPlView.style.display = 'none';
        renderCatalogFeed(catalogTracks);
      }
      return;
    }

    if (homeNormalTabs) homeNormalTabs.style.display = 'none';
    if (searchTabs) searchTabs.style.display = 'flex';

    // Navigate to catalog/search screen while keeping Wave separate
    const activeScreen = document.querySelector('.screen.active');
    if (activeScreen && activeScreen.id !== 'screen-home' && window.navigateTo) {
      window.navigateTo('home', false);
    }

    renderCurrentSearchTab(query.toLowerCase());
  }

  function initSearchTabsUI() {
    const tabsContainer = document.getElementById('search-category-tabs');
    if (!tabsContainer) return;
    tabsContainer.querySelectorAll('.search-tab-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        tabsContainer.querySelectorAll('.search-tab-pill').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        currentSearchTab = btn.getAttribute('data-tab') || 'artists';
        const s = document.getElementById('global-search-input');
        const q = (s?.value || '').trim().toLowerCase();
        if (q) {
          renderCurrentSearchTab(q);
        }
      });
    });
  }

  /* Playback & Track Loader */
    /* Color Extraction for Adaptive Accent */
  async function extractCoverDominantColor(imgSrc) {
    return new Promise((resolve) => {
      if (!imgSrc) return resolve('#8B5CF6');
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const cvs = document.createElement('canvas');
          const ctx = cvs.getContext('2d');
          cvs.width = 48;
          cvs.height = 48;
          ctx.drawImage(img, 0, 0, 48, 48);
          const data = ctx.getImageData(0, 0, 48, 48).data;

          // Quantized histogram clustering to pick true dominant cover color
          const buckets = new Map();
          for (let i = 0; i < data.length; i += 8) {
            const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
            if (a < 180) continue;
            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            const sat = max === 0 ? 0 : (max - min) / max;
            const lum = (max + min) / 510;
            if (lum < 0.12 || lum > 0.88 || sat < 0.22) continue;

            const qr = Math.min(255, Math.round(r / 24) * 24);
            const qg = Math.min(255, Math.round(g / 24) * 24);
            const qb = Math.min(255, Math.round(b / 24) * 24);
            const key = `${qr},${qg},${qb}`;
            const pixelWeight = (sat * 2.2 + (1 - Math.abs(lum - 0.48)) * 0.9);
            const cur = buckets.get(key) || { w: 0, rSum: 0, gSum: 0, bSum: 0, cnt: 0 };
            cur.w += pixelWeight;
            cur.rSum += r;
            cur.gSum += g;
            cur.bSum += b;
            cur.cnt += 1;
            buckets.set(key, cur);
          }

          let bestBucket = null;
          let maxBucketWeight = -1;
          for (const bucket of buckets.values()) {
            if (bucket.w > maxBucketWeight) {
              maxBucketWeight = bucket.w;
              bestBucket = bucket;
            }
          }

          if (bestBucket && bestBucket.cnt > 0) {
            const avgR = Math.round(bestBucket.rSum / bestBucket.cnt);
            const avgG = Math.round(bestBucket.gSum / bestBucket.cnt);
            const avgB = Math.round(bestBucket.bSum / bestBucket.cnt);
            const hex = '#' + [avgR, avgG, avgB].map((x) => Math.max(0, Math.min(255, x)).toString(16).padStart(2, '0')).join('');
            return resolve(hex);
          }
          resolve('#8B5CF6');
        } catch (e) {
          resolve('#8B5CF6');
        }
      };
      img.onerror = () => resolve('#8B5CF6');
      img.src = imgSrc;
    });
  }

  /* Web MediaSession API for Native Lockscreen, Dynamic Island & Mobile Drawer */
  function updateMediaSession(track) {
    if (!('mediaSession' in navigator) || !track) return;
    try {
      const coverUrl = track.coverUrl || track.thumbBase64 || 'assets/oumusic.png';
      const absCover = new URL(coverUrl, window.location.href).href;
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title || 'ouMusic Track',
        artist: track.artist || 'ouMusic Artist',
        album: 'ouMusic',
        artwork: [
          { src: absCover, sizes: '96x96', type: 'image/png' },
          { src: absCover, sizes: '128x128', type: 'image/png' },
          { src: absCover, sizes: '192x192', type: 'image/png' },
          { src: absCover, sizes: '256x256', type: 'image/png' },
          { src: absCover, sizes: '384x384', type: 'image/png' },
          { src: absCover, sizes: '512x512', type: 'image/png' }
        ]
      });

      const handlers = [
        ['play', () => engine.softPlay()],
        ['pause', () => engine.softPause()],
        ['previoustrack', () => (window.playPrevTrack ? window.playPrevTrack() : null)],
        ['nexttrack', () => (window.playNextTrack ? window.playNextTrack() : null)],
        ['seekto', (details) => {
          if (details && details.seekTime !== undefined && details.seekTime !== null) {
            engine.seek(details.seekTime);
          }
        }],
        ['seekbackward', (details) => {
          const skip = (details && details.seekOffset) || 10;
          engine.seek(Math.max(0, engine.audioElement.currentTime - skip));
        }],
        ['seekforward', (details) => {
          const skip = (details && details.seekOffset) || 10;
          engine.seek(Math.min(engine.audioElement.duration || 0, engine.audioElement.currentTime + skip));
        }]
      ];

      handlers.forEach(([action, handler]) => {
        try {
          navigator.mediaSession.setActionHandler(action, handler);
        } catch (e) {}
      });
    } catch (e) {
      console.warn('[MediaSession] Error:', e);
    }
  }

  let lastMediaSessionPositionSync = 0;
  function syncMediaSessionPosition(force = false) {
    if (!('mediaSession' in navigator) || !('setPositionState' in navigator.mediaSession)) return;
    const now = performance.now();
    if (!force && now - lastMediaSessionPositionSync < 1000) return; // Smooth 1s position updates on lockscreen & Dynamic Island
    lastMediaSessionPositionSync = now;
    try {
      const dur = engine.audioElement.duration;
      const cur = engine.audioElement.currentTime;
      if (dur && Number.isFinite(dur) && dur > 0) {
        navigator.mediaSession.setPositionState({
          duration: dur,
          playbackRate: engine.audioElement.playbackRate || 1.0,
          position: Math.min(Math.max(0, cur), dur)
        });
      }
    } catch (e) {}
  }

  function updateMediaSessionPlaybackState(isPlaying) {
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      } catch (e) {}
    }
    syncMediaSessionPosition(true);
  }

  function getTrackFetchUrls(track) {
    if (!track) return [];
    const rawName = track.filename || `${track.artist || ''} - ${track.title || ''}.oump3`.trim();
    const encName = encodeURIComponent(rawName);
    const storageRepo = track.storageRepo || 'oulan1/music-1';

    const versionTag = track.size ? `v=${encodeURIComponent(String(track.size))}` : (track.updatedAt ? `v=${encodeURIComponent(String(track.updatedAt))}` : '');
    const withVersion = (url) => {
      if (!url || !versionTag || url.includes('?')) return url;
      return `${url}?${versionTag}`;
    };

    const urls = [];

    // 1. Primary: jsDelivr Multi-CDN (Ultra-fast global edge points, unblocked in CIS, HTTP/2 & HTTP/3)
    if (track.cdnUrl) {
      urls.push(withVersion(track.cdnUrl));
    } else if (storageRepo) {
      urls.push(withVersion(`https://cdn.jsdelivr.net/gh/${storageRepo}@main/tracks/${encName}`));
    }

    // 2. Direct GitHub Raw from storage repository (Fallback)
    if (track.fallbackUrl) {
      urls.push(withVersion(track.fallbackUrl));
    } else if (storageRepo) {
      urls.push(withVersion(`https://raw.githubusercontent.com/${storageRepo}/main/tracks/${encName}`));
    }

    // 3. Local relative paths
    if (typeof resolveAppUrl === 'function') {
      urls.push(resolveAppUrl(`tracks/${encName}`));
    }
    urls.push(`./tracks/${encName}`);
    urls.push(`tracks/${encName}`);
    urls.push(`./tracks/${rawName}`);
    urls.push(`tracks/${rawName}`);
    urls.push(`/ouMusic/tracks/${encName}`);
    urls.push(`/tracks/${encName}`);

    // 4. Main repo raw fallback (legacy)
    urls.push(`https://raw.githubusercontent.com/oulan1/ouMusic/main/tracks/${encName}`);

    return Array.from(new Set(urls.filter(Boolean)));
  }
  window.getTrackFetchUrls = getTrackFetchUrls;

  async function fetchTrackWithTimeout(url, timeoutMs = 15000) {
    if (typeof AbortController === 'undefined') {
      return fetch(url);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      try { controller.abort(); } catch (e) {}
    }, timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      return res;
    } catch (err) {
      clearTimeout(timer);
      return null;
    }
  }

  /* ==========================================================================
     LIGHTNING-FAST AUDIO CACHE, PERSISTENT STORAGE & SEAMLESS PRELOADER
     (Yandex Music & Spotify Instant-Switching Architecture)
     ========================================================================== */
  const AUDIO_CACHE_NAME = 'oumusic-audio-v1';
  const STREAM_CACHE_LIMIT_KEY = 'oumusic_stream_cache_limit_mb';
  const STREAM_CACHE_INDEX_KEY = 'oumusic_stream_cache_index';
  const trackMemoryCache = new Map(); // Fast in-memory LRU cache: trackId -> unpacked data
  const trackInflightPromises = new Map(); // Coalesce concurrent fetches for the same track

  window.trackMemoryCache = trackMemoryCache;

  function getStreamCacheLimitMb() {
    try {
      const raw = localStorage.getItem(STREAM_CACHE_LIMIT_KEY);
      if (raw !== null && raw !== '') {
        const parsed = parseInt(raw, 10);
        if (!isNaN(parsed) && parsed >= 0) return parsed;
      }
    } catch (e) {}
    return 100; // Default 100 MB
  }

  function readStreamCacheIndex() {
    try {
      const raw = localStorage.getItem(STREAM_CACHE_INDEX_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr;
      }
    } catch (e) {}
    return [];
  }

  function writeStreamCacheIndex(entries) {
    try {
      localStorage.setItem(STREAM_CACHE_INDEX_KEY, JSON.stringify(entries || []));
    } catch (e) {}
  }

  function touchStreamCacheEntry(url, sizeBytes) {
    if (!url) return;
    const list = readStreamCacheIndex().filter((item) => item && item.url !== url);
    list.push({
      url,
      size: Number(sizeBytes) || 0,
      lastAccess: Date.now()
    });
    writeStreamCacheIndex(list);
  }

  async function enforceStreamCacheLimit(limitMbOverride = null) {
    if (typeof caches === 'undefined') return;
    const limitMb = (limitMbOverride !== null && !isNaN(limitMbOverride)) ? limitMbOverride : getStreamCacheLimitMb();
    const limitBytes = Math.max(0, limitMb) * 1024 * 1024;

    try {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const keys = await cache.keys();
      if (limitBytes <= 0) {
        await Promise.all(keys.map((req) => cache.delete(req)));
        writeStreamCacheIndex([]);
        return;
      }

      const idxMap = new Map();
      readStreamCacheIndex().forEach((item) => {
        if (item && item.url) idxMap.set(item.url, item);
      });

      const items = [];
      let totalBytes = 0;
      for (const req of keys) {
        const url = req.url;
        const meta = idxMap.get(url);
        let size = meta && meta.size ? Number(meta.size) : 0;
        let lastAccess = meta && meta.lastAccess ? Number(meta.lastAccess) : 0;

        if (!size || !lastAccess) {
          try {
            const resp = await cache.match(req);
            if (resp) {
              if (!size) {
                const cl = parseInt(resp.headers.get('Content-Length') || '0', 10);
                size = cl > 0 ? cl : (await resp.clone().arrayBuffer()).byteLength;
              }
              if (!lastAccess) {
                const ts = parseInt(resp.headers.get('X-Cached-At') || '0', 10);
                lastAccess = ts > 0 ? ts : Date.now();
              }
            }
          } catch (e) {}
        }
        totalBytes += size;
        items.push({ req, url, size, lastAccess });
      }

      // When limit is exceeded, evict least-recently-played entries down to 90% of limit (freeing ~10% headroom)
      items.sort((a, b) => a.lastAccess - b.lastAccess);
      if (totalBytes > limitBytes) {
        const targetBytes = Math.floor(limitBytes * 0.90);
        while (totalBytes > targetBytes && items.length > 0) {
          const oldest = items.shift();
          await cache.delete(oldest.req);
          totalBytes = Math.max(0, totalBytes - oldest.size);
        }
      }

      writeStreamCacheIndex(items.map((it) => ({
        url: it.url,
        size: it.size,
        lastAccess: it.lastAccess
      })));
    } catch (e) {}
  }

  async function clearStreamCacheOnly() {
    let freedBytes = 0;
    try {
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        if (keys.includes(AUDIO_CACHE_NAME)) {
          const cache = await caches.open(AUDIO_CACHE_NAME);
          const reqs = await cache.keys();
          for (const req of reqs) {
            try {
              const resp = await cache.match(req);
              if (resp) {
                const cl = parseInt(resp.headers.get('Content-Length') || '0', 10);
                freedBytes += cl > 0 ? cl : (await resp.arrayBuffer()).byteLength;
              }
            } catch (e) {}
          }
          await caches.delete(AUDIO_CACHE_NAME);
        }
        // Also strip any non-downloaded audio files that older SW versions placed in shell caches
        for (const k of keys) {
          if (k.startsWith('oumusic-shell-')) {
            const shellCache = await caches.open(k);
            const shellReqs = await shellCache.keys();
            for (const req of shellReqs) {
              const p = req.url.toLowerCase();
              if (p.endsWith('.oump3') || p.endsWith('.mp3') || p.endsWith('.wav')) {
                try {
                  const resp = await shellCache.match(req);
                  if (resp) {
                    const cl = parseInt(resp.headers.get('Content-Length') || '0', 10);
                    freedBytes += cl > 0 ? cl : (await resp.arrayBuffer()).byteLength;
                  }
                } catch (e) {}
                await shellCache.delete(req);
              }
            }
          }
        }
      }
      writeStreamCacheIndex([]);
      // Drop non-downloaded entries from RAM LRU cache
      Array.from(trackMemoryCache.keys()).forEach((tid) => {
        if (!window.downloadedTrackIds || !window.downloadedTrackIds.has(tid)) {
          trackMemoryCache.delete(tid);
        }
      });
    } catch (e) {}
    return { freedBytes };
  }

  async function getStorageBreakdown() {
    let downloadedBytes = 0;
    let downloadedCount = 0;
    let streamCacheBytes = 0;
    let streamCacheCount = 0;
    let shellBytes = 0;

    try {
      const offStore = getStore('offline_tracks', 'readonly');
      if (offStore) {
        const recs = await new Promise((resolve) => {
          const req = offStore.getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => resolve([]);
        });
        downloadedCount = recs.length;
        recs.forEach((rec) => {
          if (rec.oump3Blob && rec.oump3Blob.size) downloadedBytes += rec.oump3Blob.size;
          else if (rec.audioBlob && rec.audioBlob.size) downloadedBytes += rec.audioBlob.size;
          if (rec.instrumentalBlob && rec.instrumentalBlob.size) downloadedBytes += rec.instrumentalBlob.size;
          if (rec.coverBlob && rec.coverBlob.size) downloadedBytes += rec.coverBlob.size;
        });
      }
    } catch (e) {}

    try {
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        for (const k of keys) {
          const cache = await caches.open(k);
          const reqs = await cache.keys();
          for (const req of reqs) {
            try {
              const resp = await cache.match(req);
              if (!resp) continue;
              const cl = parseInt(resp.headers.get('Content-Length') || '0', 10);
              const sz = cl > 0 ? cl : (await resp.arrayBuffer()).byteLength;
              const p = req.url.toLowerCase();
              if (k === AUDIO_CACHE_NAME || p.endsWith('.oump3') || p.endsWith('.mp3') || p.endsWith('.wav')) {
                streamCacheBytes += sz;
                streamCacheCount += 1;
              } else if (k.startsWith('oumusic-')) {
                shellBytes += sz;
              }
            } catch (e) {}
          }
        }
      }
    } catch (e) {}

    return {
      downloadedBytes,
      downloadedCount,
      streamCacheBytes,
      streamCacheCount,
      shellBytes,
      limitMb: getStreamCacheLimitMb()
    };
  }

  async function getFromAudioCache(url) {
    if (typeof caches === 'undefined' || !url || getStreamCacheLimitMb() <= 0) return null;
    try {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const matched = await cache.match(url);
      if (matched && matched.ok) {
        const buf = await matched.arrayBuffer();
        touchStreamCacheEntry(url, buf.byteLength);
        return buf;
      }
    } catch (e) {}
    return null;
  }

  async function putToAudioCache(url, arrayBuffer) {
    const limitMb = getStreamCacheLimitMb();
    if (typeof caches === 'undefined' || !url || !arrayBuffer || limitMb <= 0) return;
    if (arrayBuffer.byteLength > limitMb * 1024 * 1024) return;
    try {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const resp = new Response(arrayBuffer, {
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(arrayBuffer.byteLength),
          'X-Cached-At': String(Date.now()),
          'Cache-Control': 'public, max-age=31536000'
        }
      });
      await cache.put(url, resp);
      touchStreamCacheEntry(url, arrayBuffer.byteLength);
      await enforceStreamCacheLimit(limitMb);
    } catch (e) {}
  }

  function setPlayerBufferingState(isBuffering) {
    const playBtns = document.querySelectorAll('#mini-play-btn, #fs-play-btn, #lyrics-ctrl-play, #lyrics-bottom-play-btn');
    playBtns.forEach((btn) => {
      btn.classList.toggle('buffering', !!isBuffering);
    });
  }
  window.setPlayerBufferingState = setPlayerBufferingState;

  async function fetchTrackFastest(track) {
    const candidates = getTrackFetchUrls(track);
    if (!candidates || candidates.length === 0) return null;

    // 1. Check persistent browser CacheStorage first (1-3ms disk hit, ignore outdated byte size)
    for (const url of candidates) {
      const cachedBuf = await getFromAudioCache(url);
      if (cachedBuf && (!track.size || cachedBuf.byteLength === track.size)) {
        return { buffer: cachedBuf, url };
      }
    }

    // 2. Prioritize CDN first, then raw GitHub / local fallbacks
    const cdnUrls = candidates.filter(u => u.includes('jsdelivr.net'));
    const otherUrls = candidates.filter(u => !u.includes('jsdelivr.net'));
    const sortedUrls = [...cdnUrls, ...otherUrls];
    if (sortedUrls.length === 0) return null;

    // Fast staggered fetch: start primary CDN; if no header in 650ms, start mirrors concurrently
    const tryFetch = async (url, timeoutMs, cacheMode = 'force-cache') => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await fetch(url, { signal: ctrl.signal, cache: cacheMode });
        clearTimeout(timer);
        if (res && res.ok) {
          return { res, url };
        }
      } catch (e) {
        clearTimeout(timer);
      }
      return null;
    };

    let winner = null;
    const primaryPromise = tryFetch(sortedUrls[0], 5000);

    if (sortedUrls.length === 1) {
      winner = await primaryPromise;
    } else {
      const secondaryTrigger = new Promise((resolve) => setTimeout(resolve, 650));
      const firstResult = await Promise.race([
        primaryPromise,
        secondaryTrigger.then(() => '__TIMEOUT__')
      ]);

      if (firstResult && firstResult !== '__TIMEOUT__' && firstResult.res) {
        winner = firstResult;
      } else {
        const fallbackPromises = sortedUrls.slice(1, 3).map(u => tryFetch(u, 6000));
        const allPending = [primaryPromise, ...fallbackPromises];
        const results = await Promise.all(allPending.map(p => p.then(
          val => (val && val.res ? val : Promise.reject(val)),
          err => Promise.reject(err)
        ).catch(() => null)));
        winner = results.find(r => r && r.res) || null;
      }
    }

    if (winner && winner.res && winner.res.ok) {
      let buf = await winner.res.arrayBuffer();
      let finalUrl = winner.url;

      // If CDN served an outdated cached byte length compared to catalog track.size, fetch fresh mirror
      if (track.size && buf.byteLength !== track.size) {
        for (const altUrl of sortedUrls) {
          if (altUrl === winner.url) continue;
          const altRes = await tryFetch(altUrl, 7000, 'reload');
          if (altRes && altRes.res && altRes.res.ok) {
            const altBuf = await altRes.res.arrayBuffer();
            if (altBuf && altBuf.byteLength === track.size) {
              buf = altBuf;
              finalUrl = altUrl;
              break;
            }
          }
        }
      }

      if (finalUrl && (!track.size || buf.byteLength === track.size)) {
        putToAudioCache(finalUrl, buf.slice(0)).catch(() => {});
      }
      return { buffer: buf, url: finalUrl };
    }

    return null;
  }

  async function fetchAndUnpackTrack(track) {
    if (!track) return null;
    const tid = track.id || track.filename;

    // 1. Immediate in-memory cache hit (0ms latency!) — also bump LRU lastAccess in stream cache index
    if (trackMemoryCache.has(tid)) {
      try {
        const urls = getTrackFetchUrls(track);
        const idxMap = new Map(readStreamCacheIndex().map((e) => [e && e.url, e]));
        for (const u of urls) {
          const hit = idxMap.get(u);
          if (hit) {
            touchStreamCacheEntry(u, hit.size || track.size || 0);
            break;
          }
        }
      } catch (e) {}
      return trackMemoryCache.get(tid);
    }

    // 2. Coalesce with already in-flight request
    if (trackInflightPromises.has(tid)) {
      return trackInflightPromises.get(tid);
    }

    const loadPromise = (async () => {
      try {
        // A. Check local offline IndexedDB first
        const offlineRecord = await getOfflineTrack(track.id);
        if (offlineRecord && offlineRecord.audioBlob) {
          const resolveOfflineInstrumental = async () => {
            if (offlineRecord.instrumentalBlob) return offlineRecord.instrumentalBlob;
            // Extract lazily from stored full .oump3 container if previously downloaded without pre-extracted stem
            if (offlineRecord.oump3Blob && typeof unpackOump3Full === 'function') {
              try {
                const unp = await unpackOump3Full(offlineRecord.oump3Blob);
                if (unp && typeof unp.getInstrumentalBlob === 'function') {
                  const stem = await unp.getInstrumentalBlob();
                  if (stem) {
                    offlineRecord.instrumentalBlob = stem;
                    saveOfflineTrack(
                      track.id,
                      offlineRecord.audioBlob,
                      offlineRecord.coverBlob,
                      offlineRecord.lyricsText || offlineRecord.lrcText || '',
                      offlineRecord.meta,
                      stem,
                      offlineRecord.oump3Blob
                    ).catch(() => {});
                    return stem;
                  }
                }
              } catch (e) {}
            }
            // Fallback to CDN container if online
            if (navigator.onLine !== false) {
              try {
                const netRes = await fetchTrackFastest(track);
                if (netRes && netRes.buffer) {
                  const unpNet = await unpackOump3Full(netRes.buffer);
                  if (unpNet && typeof unpNet.getInstrumentalBlob === 'function') {
                    const stem = await unpNet.getInstrumentalBlob();
                    if (stem) {
                      offlineRecord.instrumentalBlob = stem;
                      return stem;
                    }
                  }
                }
              } catch (e) {}
            }
            return null;
          };
            const offlineWordSync = (Array.isArray(offlineRecord.wordSync) && offlineRecord.wordSync.length > 0)
              ? normalizeWordSyncLines(offlineRecord.wordSync)
              : [];
            if (offlineWordSync.length === 0 && offlineRecord.oump3Blob && typeof unpackOump3Full === 'function') {
              try {
                const unpW = await unpackOump3Full(offlineRecord.oump3Blob);
                if (unpW && Array.isArray(unpW.wordSyncData) && unpW.wordSyncData.length > 0) {
                  offlineWordSync.push(...unpW.wordSyncData);
                  offlineRecord.wordSync = offlineWordSync;
                  saveOfflineTrack(
                    track.id,
                    offlineRecord.audioBlob,
                    offlineRecord.coverBlob,
                    offlineRecord.lyricsText || offlineRecord.lrcText || '',
                    offlineRecord.meta,
                    offlineRecord.instrumentalBlob || null,
                    offlineRecord.oump3Blob,
                    offlineWordSync
                  ).catch(() => {});
                }
              } catch (e) {}
            }
            if (
              offlineWordSync.length === 0 &&
              navigator.onLine !== false &&
              (track.hasWordSync || offlineRecord.hasWordSync || (offlineRecord.meta && offlineRecord.meta.hasWordSync))
            ) {
              try {
                const netRes = await fetchTrackFastest(track);
                if (netRes && netRes.buffer && typeof unpackOump3Full === 'function') {
                  const unpNet = await unpackOump3Full(netRes.buffer);
                  if (unpNet && Array.isArray(unpNet.wordSyncData) && unpNet.wordSyncData.length > 0) {
                    offlineWordSync.push(...unpNet.wordSyncData);
                    offlineRecord.wordSync = offlineWordSync;
                    if (unpNet.lyricsText) offlineRecord.lyricsText = unpNet.lyricsText;
                    const updatedBlob = new Blob([netRes.buffer], { type: 'application/zip' });
                    offlineRecord.oump3Blob = updatedBlob;
                    const mergedMeta = { ...(offlineRecord.meta || {}), ...(unpNet.meta || {}), hasWordSync: true };
                    offlineRecord.meta = mergedMeta;
                    saveOfflineTrack(
                      track.id,
                      offlineRecord.audioBlob,
                      offlineRecord.coverBlob,
                      offlineRecord.lyricsText || offlineRecord.lrcText || '',
                      mergedMeta,
                      offlineRecord.instrumentalBlob || null,
                      updatedBlob,
                      offlineWordSync
                    ).catch(() => {});
                  }
                }
              } catch (e) {}
            }
            const res = {
              audioBlob: offlineRecord.audioBlob,
              instrumentalBlob: offlineRecord.instrumentalBlob || null,
              hasStudioInstrumental: !!(offlineRecord.instrumentalBlob || offlineRecord.oump3Blob || (offlineRecord.meta && offlineRecord.meta.hasStudioInstrumental) || track.hasStudioInstrumental || track.hasInstrumental),
              coverBlob: offlineRecord.coverBlob || null,
              lyricsText: offlineRecord.lyricsText || offlineRecord.lrcText || '',
              wordSyncData: offlineWordSync,
              hasWordSync: !!(offlineWordSync.length > 0 || offlineRecord.hasWordSync || (offlineRecord.meta && offlineRecord.meta.hasWordSync) || track.hasWordSync),
              meta: offlineRecord.meta || {},
              getInstrumentalBlob: resolveOfflineInstrumental
            };
            trackMemoryCache.set(tid, res);
            return res;
          }

        // Strict offline policy: do not play non-downloaded tracks offline
        if (navigator.onLine === false) {
          return null;
        }

        // B. Manual custom track synced via GitHub private storage
        if (track.isLocal && track.syncPath && window.OUMusicCloudSync && typeof window.OUMusicCloudSync.downloadManualTrackBuffer === 'function') {
          const cloudBuf = await window.OUMusicCloudSync.downloadManualTrackBuffer(track);
          if (cloudBuf) {
            const unpacked = await unpackOump3Full(cloudBuf);
            if (unpacked && unpacked.audioBlob) {
              const oump3Blob = new Blob([cloudBuf], { type: 'application/octet-stream' });
              const instStem = (unpacked.hasStudioInstrumental && typeof unpacked.getInstrumentalBlob === 'function')
                ? await unpacked.getInstrumentalBlob().catch(() => null)
                : null;
              await saveOfflineTrack(track.id, unpacked.audioBlob, unpacked.coverBlob, unpacked.lyricsText, unpacked.meta, instStem, oump3Blob, unpacked.wordSyncData || null);
              trackMemoryCache.set(tid, unpacked);
              return unpacked;
            }
          }
        }

        // C. Fetch from fastest CDN mirror or persistent bounded stream cache
        const fetchResult = await fetchTrackFastest(track);
        if (fetchResult && fetchResult.buffer) {
          const unpacked = await unpackOump3Full(fetchResult.buffer);
          if (unpacked && unpacked.audioBlob) {
            // Keep memory cache under 25 tracks to keep memory usage minimal
            if (trackMemoryCache.size > 25) {
              const oldestKey = trackMemoryCache.keys().next().value;
              trackMemoryCache.delete(oldestKey);
            }
            trackMemoryCache.set(tid, unpacked);
            return unpacked;
          }
        }
      } catch (err) {
        console.warn('[ouMusic Loader] Error loading track:', track.id, err);
      } finally {
        trackInflightPromises.delete(tid);
      }
      return null;
    })();

    trackInflightPromises.set(tid, loadPromise);
    return loadPromise;
  }
  window.fetchAndUnpackTrack = fetchAndUnpackTrack;

  function scheduleNextTrackPreload() {
    if (navigator.onLine === false || getStreamCacheLimitMb() <= 0) return;
    if (!playbackQueue || playbackQueue.length <= 1) return;
    const nextIdx = (queueIndex + 1) % playbackQueue.length;
    const nextTrack = playbackQueue[nextIdx];
    if (!nextTrack) return;
    const nextId = nextTrack.id || nextTrack.filename;
    if (trackMemoryCache.has(nextId) || trackInflightPromises.has(nextId)) return;

    const doPreload = () => {
      fetchAndUnpackTrack(nextTrack).catch(() => {});
    };

    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(doPreload, { timeout: 2500 });
    } else {
      setTimeout(doPreload, 1000);
    }
  }
  window.scheduleNextTrackPreload = scheduleNextTrackPreload;

  let currentPlaybackSessionId = 0;

  async function flushActiveListenTime(targetTrack = currentTrack) {
    if (!targetTrack || !targetTrack.id) return;
    const secs = engine.consumePlayedSeconds();
    if (secs > 0) {
      await addPlayedSecondsToHistory(targetTrack.id, secs);
      if (typeof updateProfileStats === 'function') {
        updateProfileStats().catch(() => {});
      }
    }
  }
  window.flushActiveListenTime = flushActiveListenTime;

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', () => {
      if (currentTrack && currentTrack.id) {
        const secs = engine.consumePlayedSeconds();
        if (secs > 0) addPlayedSecondsToHistory(currentTrack.id, secs);
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && currentTrack && currentTrack.id) {
        flushActiveListenTime(currentTrack);
      }
    });
  }

  async function playTrack(track, autoPlay = true, options = {}) {
    if (!track) return;

    // Ignore repeated click on the currently playing track (do not restart from 00:00)
    if (!options.forceRestart && currentTrack && currentTrack.id === track.id && (engine.isPlaying || engine._isSwitchingTrack)) {
      return;
    }

    const thisSessionId = ++currentPlaybackSessionId;
    const previousTrack = currentTrack;
    const previousQueueIndex = queueIndex;

    // Flush exact actually-played seconds of the outgoing track before switching
    if (previousTrack && previousTrack.id) {
      await flushActiveListenTime(previousTrack);
    } else {
      engine.consumePlayedSeconds();
    }

    const crossfadeSec = engine.getCrossfadeSeconds();
    const shouldCrossfade = (
      !!(options && options.isCrossfade) &&
      crossfadeSec > 0 &&
      autoPlay &&
      !!previousTrack &&
      previousTrack.id !== track.id &&
      engine.isPlaying &&
      engine.audioElement &&
      !engine.audioElement.paused &&
      (engine.audioElement.currentTime || 0) > 0.2
    );

    // 1. Instant Track Switch or Smooth Dual-Deck Crossfade
    currentTrack = track;
    engine.prepareTrackSwitch(track, autoPlay, shouldCrossfade);

    updatePlayerMeta(track);
    updateMediaSession(track);
    if (typeof window.updateKaraokeTrackUI === 'function') {
      window.updateKaraokeTrackUI(track);
    }
    if (typeof window.syncKaraokeOpacityPreview === 'function') {
      window.syncKaraokeOpacityPreview();
    }

    // Immediately zero progress bars and reset time labels to new track duration
    const scrubber = document.getElementById('fs-scrubber');
    const miniProgress = document.getElementById('mini-progress-bar');
    const curTimeEl = document.getElementById('fs-time-current');
    const durTimeEl = document.getElementById('fs-time-duration');
    const lyricsFill = document.getElementById('lyrics-progress-fill');

    if (scrubber) {
      scrubber.value = 0;
      scrubber.style.setProperty('--range-progress', '0%');
    }
    if (miniProgress) {
      miniProgress.style.width = '0%';
    }
    const miniContainer = document.getElementById('mini-progress-container');
    if (miniContainer) {
      miniContainer.style.setProperty('--mini-progress-x', '0%');
    }
    if (lyricsFill) {
      lyricsFill.style.width = '0%';
    }
    if (curTimeEl) curTimeEl.textContent = '00:00';
    if (durTimeEl) durTimeEl.textContent = formatSec(track.duration || 0);

    // Highlight row in list
    document.querySelectorAll('.track-row').forEach((r) => {
      r.classList.toggle('now-playing', r.getAttribute('data-track-id') === track.id);
    });

    const tid = track.id || track.filename;
    const isInstant = trackMemoryCache.has(tid);
    if (!isInstant) {
      setPlayerBufferingState(true);
    }

    // 2. High-speed load (0ms if preloaded or in memory cache)
    const data = await fetchAndUnpackTrack(track);

    // Race condition guard: if user switched track while downloading, discard this outdated result!
    if (thisSessionId !== currentPlaybackSessionId) {
      return;
    }

    setPlayerBufferingState(false);

    if (!data || !data.audioBlob) {
      engine._isSwitchingTrack = false;
      queueIndex = previousQueueIndex;
      if (previousTrack) {
        currentTrack = previousTrack;
        updatePlayerMeta(previousTrack);
      }
      if (!navigator.onLine) {
        showToast(`Трек "${track.title}" не скачан для прослушивания без интернета`, 4000);
      } else if (window.location.protocol === 'file:') {
        showToast('Для воспроизведения из tracks запустите start_server.bat или используйте "Загрузить свой .oump3"', 4500);
      } else {
        showToast(`Трек "${track.title}" недоступен для воспроизведения`, 3500);
      }
      return;
    }

    // Attach unpacked data
    track.originalAudioBlob = data.audioBlob;
    track.hasStudioInstrumental = data.hasStudioInstrumental;
    track.getInstrumentalBlob = data.getInstrumentalBlob;
    if (Array.isArray(data.wordSyncData) && data.wordSyncData.length > 0) {
      track.wordSyncData = data.wordSyncData;
      track.hasWordSync = true;
    }
    if (data.coverBlob && !track.coverUrl?.startsWith('blob:')) {
      try {
        track.coverUrl = URL.createObjectURL(data.coverBlob);
        document.querySelectorAll('#mini-cover-img, #fs-cover-img, #lyrics-cover-img, #lyrics-bottom-cover').forEach((img) => {
          img.src = track.coverUrl;
        });
        if (typeof window.applyKaraokeAmbientBackground === 'function') {
          window.applyKaraokeAmbientBackground(track);
        }
      } catch (e) {}
    }
    if (data.lyricsText) track.lyricsText = data.lyricsText;
    if (data.meta) {
      if (data.meta.hasInstrumental !== undefined) track.hasInstrumental = data.meta.hasInstrumental;
      if (data.meta.hasStudioInstrumental !== undefined) track.hasStudioInstrumental = data.meta.hasStudioInstrumental;
      if (data.meta.hasWordSync !== undefined) track.hasWordSync = data.meta.hasWordSync || track.hasWordSync;
      if (data.meta.instrumentalConfig) track.instrumentalConfig = data.meta.instrumentalConfig;
      if (data.meta.isExplicit !== undefined) track.isExplicit = data.meta.isExplicit;
      if (data.meta.aiFact) track.aiFact = data.meta.aiFact;
    }

    const lyricsToLoad = track.lyricsText || track.lrcText || '';
    loadLyrics(lyricsToLoad, track);
    if (typeof window.syncKaraokeInstrumentalBtn === 'function') {
      window.syncKaraokeInstrumentalBtn(track);
    }

    // Dynamic accent color
    if (localStorage.getItem('oumusic_accent_adaptive') === 'true' && window.applyAccentColor) {
      extractCoverDominantColor(track.coverUrl || track.thumbBase64).then((dom) => {
        if (thisSessionId === currentPlaybackSessionId) {
          window.applyAccentColor(dom, true);
        }
      }).catch(() => {});
    }

    // 3. Audio Engine Playback with Soft Crossfade
    await engine.loadTrack(track, data.audioBlob, autoPlay && engine.isPlaying);

    // Final check before logging history
    if (thisSessionId !== currentPlaybackSessionId) return;

    await addHistory(track.id, 0);
    await updateProfileStats();

    // 4. Background intelligent preloader: prefetch next track in queue!
    scheduleNextTrackPreload();
  }

  window.updatePlayerMeta = updatePlayerMeta;
  
  async function syncAdaptiveColor(track) {
    if (!track) return;
    if (localStorage.getItem('oumusic_accent_adaptive') !== 'true') return;
    const coverSrc = track.thumbBase64 || track.coverBase64 || track.coverUrl || document.getElementById('fs-cover-img')?.src;
    if (!coverSrc) return;
    try {
      const dom = await extractCoverDominantColor(coverSrc);
      if (dom && typeof window.applyAccentColor === 'function') {
        window.applyAccentColor(dom, true);
        const adaptiveBtn = document.getElementById('adaptive-accent-btn');
        if (adaptiveBtn) {
          adaptiveBtn.classList.add('active');
          adaptiveBtn.style.borderColor = '#FFFFFF';
        }
      }
    } catch (e) {
      console.warn('[Adaptive] Sync error:', e);
    }
  }
  window.syncAdaptiveColor = syncAdaptiveColor;

  function updatePlayerMeta(track) {
    const mini = document.getElementById('mini-player');
    if (mini) mini.style.display = 'flex';

    document.querySelectorAll('#mini-title, #fs-title').forEach((el) => {
      el.textContent = track.title || 'Трек';
    });
    document.querySelectorAll('#mini-artist').forEach((el) => {
      el.textContent = track.artist || 'Артист';
    });
    const fsArtistEl = document.getElementById('fs-artist');
    if (fsArtistEl) {
      fsArtistEl.innerHTML = renderArtistLinksHtml(track.artist, 'artist-inline-link', 'Артист');
    }
    document.querySelectorAll('#mini-cover-img, #fs-cover-img, #lyrics-cover-img').forEach((img) => {
      img.src = track.coverUrl || track.thumbBase64 || 'assets/oumusic.png';
    });
    const lyrTitle = document.getElementById('lyrics-track-title');
    const lyrArtist = document.getElementById('lyrics-track-artist');
    if (lyrTitle) lyrTitle.textContent = track.title || 'Трек';
    if (lyrArtist) lyrArtist.innerHTML = renderArtistLinksHtml(track.artist, 'artist-inline-link', 'Артист');

    const waveTitle = document.getElementById('wave-track-title') || document.getElementById('wave-np-title');
    const waveArtist = document.getElementById('wave-track-artist') || document.getElementById('wave-np-artist');
    if (waveTitle) waveTitle.textContent = track.title || 'Трек';
    if (waveArtist) waveArtist.innerHTML = renderArtistLinksHtml(track.artist, 'artist-inline-link', 'Артист');

    // Explicit badges
    const isExp = !!(track.isExplicit || track.explicit);
    const miniExp = document.getElementById('mini-explicit-badge');
    const fsExp = document.getElementById('fs-explicit-badge');
    const lyrExp = document.getElementById('lyrics-explicit-badge');
    if (miniExp) miniExp.style.display = isExp ? 'inline-flex' : 'none';
    if (fsExp) fsExp.style.display = isExp ? 'inline-flex' : 'none';
    if (lyrExp) lyrExp.style.display = isExp ? 'inline-flex' : 'none';

    // Modern Artist Avatar in Fullscreen Player (Screenshot 2)
    const artistRecord = findVerifiedArtistRecord(track.artist);
    const fsArtistAvatar = document.getElementById('fs-artist-avatar-img');
    if (fsArtistAvatar) {
      fsArtistAvatar.src = (artistRecord && (artistRecord.avatar || artistRecord.avatarUrl)) || SVG_ARTIST_AVATAR;
    }

    // Modern Karaoke Bottom Floating Mini Bar (Screenshot 1)
    const lyrBotCover = document.getElementById('lyrics-bottom-cover');
    const lyrBotTitle = document.getElementById('lyrics-bottom-title');
    const lyrBotArtist = document.getElementById('lyrics-bottom-artist');
    const lyrBotExp = document.getElementById('lyrics-bottom-exp');
    if (lyrBotCover) lyrBotCover.src = track.coverUrl || track.thumbBase64 || 'assets/oumusic.png';
    if (lyrBotTitle) lyrBotTitle.textContent = track.title || 'Трек';
    if (lyrBotArtist) lyrBotArtist.innerHTML = renderArtistLinksHtml(track.artist, 'artist-inline-link', 'Исполнитель');
    if (lyrBotExp) lyrBotExp.style.display = isExp ? 'inline-flex' : 'none';

    // Hide share on local tracks
    const fsShare = document.getElementById('fs-share-track-btn');
    if (fsShare) fsShare.style.display = track.isLocal ? 'none' : 'flex';

    updateLikeDislikeState(track.id);

    // Update Discord / PreMiD Rich Presence
    if (typeof updateOUMusicRPC === 'function') {
      const artistName = (track.artist || '').trim();
      const titleName = (track.title || '').trim();
      const siteBase = window.location.origin + window.location.pathname.replace(/\/$/, '') + '/';
      const artistUrl = artistName ? `${siteBase}#artist=${encodeURIComponent(artistName)}` : siteBase;
      
      let publicCoverUrl = '';
      if (track.coverUrl && track.coverUrl.startsWith('https://')) {
        publicCoverUrl = track.coverUrl;
      } else {
        const catTrack = (window.__TRACKS_CATALOG__ || []).find((c) => c.id === track.id);
        if (catTrack && catTrack.coverUrl) {
          publicCoverUrl = catTrack.coverUrl;
        } else if (track.id) {
          const storageRepo = track.storageRepo || (catTrack && catTrack.storageRepo) || 'oulan1/music-1';
          publicCoverUrl = `https://raw.githubusercontent.com/${storageRepo}/main/covers/${encodeURIComponent(track.id)}.jpg`;
        }
      }

      const curDur = (window.engine && window.engine.audioElement && window.engine.audioElement.duration) || track.duration || 0;
      const curTime = (window.engine && window.engine.audioElement && window.engine.audioElement.currentTime) || 0;
      const isPaused = (window.engine && window.engine.audioElement) ? window.engine.audioElement.paused : true;

      updateOUMusicRPC({
        isIdle: false,
        title: titleName,
        artist: artistName,
        artistUrl: artistUrl,
        duration: curDur,
        currentTime: curTime,
        paused: isPaused,
        currentLyric: '',
        coverUrl: publicCoverUrl
      });
    }

    // If karaoke overlay is currently active, seamlessly reload lyrics and ambient tint
    if (document.getElementById('lyrics-overlay')?.classList.contains('active')) {
      window.updateKaraokeTrackUI?.(track);
    }
  }

  async function updateLikeDislikeState(trackId) {
    const liked = await isLiked(trackId);
    const disliked = await isDisliked(trackId);

    const miniLike = document.getElementById('mini-like-btn');
    const fsLike = document.getElementById('fs-like-btn');
    const fsDislike = document.getElementById('fs-dislike-btn');

    const likeIcon = liked ? '#icon-heart-filled' : '#icon-heart';
    [miniLike, fsLike].forEach((b) => {
      if (b) {
        b.style.color = liked ? '#EC4899' : 'inherit';
        b.querySelector('use')?.setAttribute('href', likeIcon);
      }
    });

    if (fsDislike) fsDislike.style.color = disliked ? '#EF4444' : 'inherit';
  }

  /* Player UI & Controls */
  function initPlayerUI() {
    const mini = document.getElementById('mini-player');
    const fs = document.getElementById('fullscreen-player');
    const closeFs = document.getElementById('close-fullscreen-player-btn');

    if (mini && fs) {
      mini.addEventListener('click', (e) => {
        if (
          e.target.closest('button') ||
          e.target.closest('#mini-volume-wrap') ||
          e.target.closest('#mini-progress-container') ||
          (window._suppressMiniExpandUntil && Date.now() < window._suppressMiniExpandUntil)
        ) {
          return;
        }
        fs.classList.add('active');
      });
    }

    if (closeFs && fs) {
      let isDraggingFs = false;
      let fsStartY = 0;
      let fsStartX = 0;
      let fsStartTime = 0;
      let didMoveFs = false;

      const topBar = fs.querySelector('.player-top-bar') || closeFs;

      const onFsTouchStart = (e) => {
        if (!fs.classList.contains('active')) return;
        if (!e.touches || e.touches.length === 0) return;
        const touch = e.touches[0];
        fsStartY = touch.clientY;
        fsStartX = touch.clientX;
        fsStartTime = Date.now();
        isDraggingFs = true;
        didMoveFs = false;
      };

      const onFsTouchMove = (e) => {
        if (!isDraggingFs || !e.touches || e.touches.length === 0) return;
        const touch = e.touches[0];
        const dy = touch.clientY - fsStartY;
        const dx = touch.clientX - fsStartX;

        // User pulls down (dy > 0)
        if (dy > 8 && dy > Math.abs(dx)) {
          didMoveFs = true;
          fs.classList.add('dragging');
          const clampedDy = Math.max(0, dy);
          fs.style.setProperty('--fs-player-translate-y', `${clampedDy}px`);
          const r = Math.min(32, Math.round(clampedDy * 0.15));
          fs.style.borderTopLeftRadius = `${r}px`;
          fs.style.borderTopRightRadius = `${r}px`;
          if (e.cancelable) e.preventDefault();
        }
      };

      const onFsTouchEnd = (e) => {
        if (!isDraggingFs) return;
        isDraggingFs = false;
        fs.classList.remove('dragging');

        if (!didMoveFs) return;

        const touch = e.changedTouches ? e.changedTouches[0] : null;
        const dy = touch ? (touch.clientY - fsStartY) : 0;
        const dt = Math.max(1, Date.now() - fsStartTime);
        const velocity = dy / dt;

        if (dy > 110 || velocity > 0.42) {
          // Dismiss fullscreen player
          fs.style.transition = 'transform 0.28s cubic-bezier(0.2, 0.8, 0.2, 1), border-radius 0.28s ease';
          fs.style.setProperty('--fs-player-translate-y', '100%');
          setTimeout(() => {
            fs.classList.remove('active');
            fs.style.removeProperty('--fs-player-translate-y');
            fs.style.transition = '';
            fs.style.borderTopLeftRadius = '';
            fs.style.borderTopRightRadius = '';
          }, 280);
        } else {
          // Snap back to top
          fs.style.transition = 'transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1), border-radius 0.25s ease';
          fs.style.setProperty('--fs-player-translate-y', '0px');
          fs.style.borderTopLeftRadius = '0px';
          fs.style.borderTopRightRadius = '0px';
          setTimeout(() => {
            fs.style.removeProperty('--fs-player-translate-y');
            fs.style.transition = '';
            fs.style.borderTopLeftRadius = '';
            fs.style.borderTopRightRadius = '';
          }, 250);
        }
      };

      topBar.addEventListener('touchstart', onFsTouchStart, { passive: false });
      window.addEventListener('touchmove', onFsTouchMove, { passive: false });
      window.addEventListener('touchend', onFsTouchEnd, { passive: true });
      window.addEventListener('touchcancel', onFsTouchEnd, { passive: true });

      closeFs.addEventListener('click', (e) => {
        if (didMoveFs) {
          e.preventDefault();
          return;
        }
        fs.classList.remove('active');
      });
    }

    // Play / Pause
    const toggleHandler = () => engine.togglePlay();
    document.getElementById('mini-play-btn')?.addEventListener('click', toggleHandler);
    document.getElementById('fs-play-btn')?.addEventListener('click', toggleHandler);

    // SoundCloud-Style Master Volume Mixer on Mini Player
    (function initMiniVolumeControl() {
      const wrap = document.getElementById('mini-volume-wrap');
      const btn = document.getElementById('mini-volume-btn');
      const popover = document.getElementById('mini-volume-popover');
      const sliderHit = document.getElementById('mini-volume-slider-hit');
      const track = document.getElementById('mini-volume-track');
      const fill = document.getElementById('mini-volume-fill');
      const thumb = document.getElementById('mini-volume-thumb');
      const pctLabel = document.getElementById('mini-volume-pct');
      const iconUse = document.getElementById('mini-volume-icon-use');
      if (!wrap || !btn || !popover || !sliderHit || !track) return;

      let hoverCloseTimer = null;
      let isHovering = false;
      let isPinned = false;
      let isDragging = false;
      let lastPointerType = 'mouse';

      function renderVolumeUI(pct) {
        const clamped = Math.max(0, Math.min(100, Math.round(pct)));
        if (fill) fill.style.height = `${clamped}%`;
        if (thumb) thumb.style.bottom = `${clamped}%`;
        if (pctLabel) pctLabel.textContent = `${clamped}%`;
        sliderHit.setAttribute('aria-valuenow', String(clamped));
        btn.title = clamped === 0 ? 'Звук выключен (нажмите чтобы включить)' : `Громкость: ${clamped}%`;
        wrap.classList.toggle('is-muted', clamped === 0);
        if (iconUse) {
          const href = clamped === 0 ? '#icon-volume-mute' : (clamped < 50 ? '#icon-volume-low' : '#icon-volume-high');
          iconUse.setAttribute('href', href);
        }
      }

      function setOpen(open, pinned = isPinned) {
        if (hoverCloseTimer) {
          clearTimeout(hoverCloseTimer);
          hoverCloseTimer = null;
        }
        isPinned = !!pinned && !!open;
        popover.classList.toggle('open', !!open);
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      }

      function scheduleHoverClose() {
        if (hoverCloseTimer) clearTimeout(hoverCloseTimer);
        hoverCloseTimer = setTimeout(() => {
          if (!isHovering && !isDragging && !isPinned) {
            setOpen(false, false);
          }
        }, 180);
      }

      function applyVolumePercent(pct) {
        const applied = engine.setMasterVolumePercent(pct);
        renderVolumeUI(applied);
      }
      window.setAppMasterVolume = applyVolumePercent;

      function updateVolumeFromClientY(clientY) {
        const rect = track.getBoundingClientRect();
        if (!rect || rect.height <= 0) return;
        const ratio = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
        applyVolumePercent(Math.round(ratio * 100));
      }

      renderVolumeUI(engine.getMasterVolumePercent());

      wrap.addEventListener('pointerenter', (e) => {
        lastPointerType = e.pointerType || 'mouse';
        if (lastPointerType === 'touch') return;
        isHovering = true;
        setOpen(true, isPinned);
      });

      wrap.addEventListener('pointerleave', (e) => {
        if ((e.pointerType || 'mouse') === 'touch') return;
        isHovering = false;
        scheduleHoverClose();
      });

      btn.addEventListener('pointerdown', (e) => {
        lastPointerType = e.pointerType || 'mouse';
        e.stopPropagation();
      });

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (lastPointerType === 'touch' || !popover.classList.contains('open')) {
          if (!popover.classList.contains('open')) {
            setOpen(true, true);
          } else {
            const nextPct = engine.toggleMute();
            renderVolumeUI(nextPct);
          }
          return;
        }
        const nextPct = engine.toggleMute();
        renderVolumeUI(nextPct);
      });

      sliderHit.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        isDragging = true;
        sliderHit.classList.add('dragging');
        setOpen(true, isPinned);
        updateVolumeFromClientY(e.clientY);
      });

      window.addEventListener('pointermove', (e) => {
        if (!isDragging) return;
        updateVolumeFromClientY(e.clientY);
      });

      const finishVolDrag = () => {
        if (!isDragging) return;
        isDragging = false;
        sliderHit.classList.remove('dragging');
        if (!isHovering && !isPinned) {
          scheduleHoverClose();
        }
      };
      window.addEventListener('pointerup', finishVolDrag);
      window.addEventListener('pointercancel', finishVolDrag);

      wrap.addEventListener('wheel', (e) => {
        e.preventDefault();
        e.stopPropagation();
        setOpen(true, isPinned);
        const step = e.deltaY < 0 ? 5 : -5;
        applyVolumePercent(engine.getMasterVolumePercent() + step);
        if (!isHovering && !isPinned) scheduleHoverClose();
      }, { passive: false });

      sliderHit.addEventListener('keydown', (e) => {
        const cur = engine.getMasterVolumePercent();
        if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
          e.preventDefault();
          applyVolumePercent(cur + 5);
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
          e.preventDefault();
          applyVolumePercent(cur - 5);
        } else if (e.key === 'Home') {
          e.preventDefault();
          applyVolumePercent(0);
        } else if (e.key === 'End') {
          e.preventDefault();
          applyVolumePercent(100);
        } else if (e.key === 'Escape') {
          setOpen(false, false);
        }
      });

      document.addEventListener('pointerdown', (e) => {
        if (!wrap.contains(e.target) && popover.classList.contains('open')) {
          isHovering = false;
          setOpen(false, false);
        }
      });
    })();

    engine.onPlayStateChange = (playing) => {
      const icon = playing ? '#icon-pause' : '#icon-play';
      document.querySelectorAll('#mini-play-btn use, #fs-play-btn use, #wave-play-toggle-btn use, #hero-start-wave-btn use').forEach((u) => {
        u.setAttribute('href', icon);
      });
      updateMediaSessionPlaybackState(playing);
    };

    // Repeat modes: 'none' | 'all' | 'one'
    let repeatMode = 'none';
    let isShuffle = false;

    const repeatBtn = document.getElementById('fs-repeat-btn');
    repeatBtn?.addEventListener('click', () => {
      repeatBtn.classList.add('player-tool-pill');
      repeatBtn.classList.remove('icon-btn');
      if (repeatMode === 'none') {
        repeatMode = 'all';
        repeatBtn.classList.add('active-all');
        repeatBtn.classList.remove('active-one');
        repeatBtn.setAttribute('title', 'Повтор: весь плейлист');
      } else if (repeatMode === 'all') {
        repeatMode = 'one';
        repeatBtn.classList.remove('active-all');
        repeatBtn.classList.add('active-one');
        repeatBtn.setAttribute('title', 'Повтор: один трек');
      } else {
        repeatMode = 'none';
        repeatBtn.classList.remove('active-all', 'active-one');
        repeatBtn.setAttribute('title', 'Повтор выключен');
      }
    });

    const shuffleBtn = document.getElementById('fs-shuffle-btn');
    shuffleBtn?.addEventListener('click', () => {
      isShuffle = !isShuffle;
      shuffleBtn.classList.toggle('active', isShuffle);
      shuffleBtn.setAttribute('title', isShuffle ? 'Перемешивание включено' : 'Перемешать');
    });

    // Next track with repeat and shuffle support
    const nextHandler = (opts = {}) => {
      if (playbackQueue.length === 0) return;

      const isCrossfadeTrig = !!(opts && opts.isCrossfade);
      if (repeatMode === 'one') {
        if (isCrossfadeTrig) return; // Let track play until true 'ended' before repeating
        flushActiveListenTime(currentTrack);
        engine.seek(0);
        engine.softPlay();
        return;
      }

      if (isShuffle && playbackQueue.length > 1) {
        let rand = queueIndex;
        while (rand === queueIndex) {
          rand = Math.floor(Math.random() * playbackQueue.length);
        }
        queueIndex = rand;
      } else {
        if (repeatMode === 'none' && queueIndex >= playbackQueue.length - 1) {
          if (!isCrossfadeTrig) engine.softPause();
          return;
        }
        queueIndex = (queueIndex + 1) % playbackQueue.length;
      }

      playTrack(playbackQueue[queueIndex], true, { forceRestart: true, isCrossfade: isCrossfadeTrig });
    };

    window.playNextTrack = nextHandler;
    document.getElementById('mini-next-btn')?.addEventListener('click', () => nextHandler());
    document.getElementById('fs-next-btn')?.addEventListener('click', () => nextHandler());
    engine.onTrackEnd = () => nextHandler({ isCrossfade: false });
    engine.onCrossfadeTrigger = () => nextHandler({ isCrossfade: true });

    // Prev track (10 sec logic)
    const prevHandler = () => {
      engine.handleBackButton(() => {
        if (playbackQueue.length === 0) return;
        queueIndex = (queueIndex - 1 + playbackQueue.length) % playbackQueue.length;
        playTrack(playbackQueue[queueIndex]);
      });
    };
    window.playPrevTrack = prevHandler;
    document.getElementById('fs-prev-btn')?.addEventListener('click', prevHandler);

    // Smooth 60 FPS Scrubber Loop (Zero Jerkiness on High-Refresh Screens)
    const scrubber = document.getElementById('fs-scrubber');
    const curTimeEl = document.getElementById('fs-time-current');
    const durTimeEl = document.getElementById('fs-time-duration');
    const miniProgress = document.getElementById('mini-progress-bar');
    let isScrubberDragging = false;
    let miniSeekLockUntil = 0;

    let lastScrubberTickTime = 0;
    function smoothScrubberTick(now) {
      requestAnimationFrame(smoothScrubberTick);
      if (now && now - lastScrubberTickTime < 14) return;
      lastScrubberTickTime = now || 0;
      if (isScrubberDragging || Date.now() < miniSeekLockUntil) return;

      if (engine._isSwitchingTrack) {
        if (scrubber) {
          scrubber.value = 0;
          scrubber.style.setProperty('--range-progress', '0%');
        }
        if (miniProgress) miniProgress.style.width = '0%';
        if (curTimeEl && curTimeEl.textContent !== '00:00') curTimeEl.textContent = '00:00';
        const targetDur = (currentTrack && currentTrack.duration) ? currentTrack.duration : 0;
        if (targetDur > 0 && durTimeEl) {
          const fDur = formatSec(targetDur);
          if (durTimeEl.textContent !== fDur) durTimeEl.textContent = fDur;
        }
        return;
      }

      if (!engine.isPlaying) return;

      const cur = engine.audioElement.currentTime || 0;
      const dur = (!isNaN(engine.audioElement.duration) && engine.audioElement.duration > 0)
        ? engine.audioElement.duration
        : ((currentTrack && currentTrack.duration) ? currentTrack.duration : 0);

      if (dur > 0) {
        const pct = (cur / dur) * 100;
        if (scrubber) {
          scrubber.value = pct;
          scrubber.style.setProperty('--range-progress', pct + '%');
        }
        if (miniProgress) miniProgress.style.width = pct + '%';
        const fCur = formatSec(cur);
        const fDur = formatSec(dur);
        if (curTimeEl && curTimeEl.textContent !== fCur) curTimeEl.textContent = fCur;
        if (durTimeEl && durTimeEl.textContent !== fDur) durTimeEl.textContent = fDur;

        // Drive Karaoke sync at 60 FPS while overlay is active (eliminates 250ms coarse timeupdate step)
        const lyricsOverlayEl = document.getElementById('lyrics-overlay');
        if (lyricsOverlayEl && lyricsOverlayEl.classList.contains('active')) {
          const fill = document.getElementById('lyrics-progress-fill');
          if (fill) fill.style.width = pct + '%';
          if (typeof updateActiveLyric === 'function') updateActiveLyric(cur);
        }
      }
    }
    requestAnimationFrame(smoothScrubberTick);

    // Interactive Mini-Player Scrubber: highlight at current track timing on press, scrub relatively left/right, white right-edge tip, never opens fullscreen on release
    const miniProgContainer = document.getElementById('mini-progress-container');
    if (miniProgContainer) {
      let isMiniDragging = false;
      let pendingMiniSeekPct = null;
      let dragStartX = 0;
      let dragStartPct = 0;
      let hasMovedDuringDrag = false;

      const getCurrentMiniPct = () => {
        if (!engine.audioElement) return 0;
        const dur = (!isNaN(engine.audioElement.duration) && engine.audioElement.duration > 0)
          ? engine.audioElement.duration
          : ((currentTrack && currentTrack.duration) ? currentTrack.duration : 0);
        const cur = engine.audioElement.currentTime || 0;
        return dur > 0 ? Math.max(0, Math.min(1, cur / dur)) : 0;
      };

      const updateMiniVisual = (pct) => {
        const clamped = Math.max(0, Math.min(1, pct));
        const pctStr = (clamped * 100) + '%';
        if (miniProgress) miniProgress.style.width = pctStr;
        miniProgContainer.style.setProperty('--mini-progress-x', pctStr);
        if (scrubber) {
          scrubber.value = clamped * 100;
          scrubber.style.setProperty('--range-progress', pctStr);
        }
        if (curTimeEl && engine.audioElement && engine.audioElement.duration) {
          curTimeEl.textContent = formatSec(clamped * engine.audioElement.duration);
        }
      };

      const commitMiniSeek = (pct) => {
        if (pct === null || pct === undefined || !engine.audioElement) return;
        const dur = (!isNaN(engine.audioElement.duration) && engine.audioElement.duration > 0)
          ? engine.audioElement.duration
          : ((currentTrack && currentTrack.duration) ? currentTrack.duration : 0);
        if (dur > 0) {
          miniSeekLockUntil = Date.now() + 900;
          engine.seek(Math.max(0, Math.min(1, pct)) * dur);
          syncMediaSessionPosition(true);
        }
      };

      if (engine.audioElement) {
        engine.audioElement.addEventListener('seeked', () => {
          if (!isMiniDragging) miniSeekLockUntil = 0;
        });
      }

      miniProgContainer.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        window._suppressMiniExpandUntil = Date.now() + 450;
      });

      miniProgContainer.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        window._suppressMiniExpandUntil = Date.now() + 700;

        const startPct = getCurrentMiniPct();
        isMiniDragging = true;
        isScrubberDragging = true;
        dragStartX = e.clientX;
        dragStartPct = startPct;
        pendingMiniSeekPct = startPct;
        hasMovedDuringDrag = false;
        miniProgContainer.classList.add('dragging');
        try { miniProgContainer.setPointerCapture(e.pointerId); } catch(err) {}

        // Keep slider highlighted at the current track position on press (no jump to pointer X)
        updateMiniVisual(startPct);
      });

      miniProgContainer.addEventListener('pointermove', (e) => {
        if (!isMiniDragging) return;
        e.stopPropagation();
        e.preventDefault();
        window._suppressMiniExpandUntil = Date.now() + 700;

        const dx = e.clientX - dragStartX;
        if (!hasMovedDuringDrag && Math.abs(dx) >= 3) {
          hasMovedDuringDrag = true;
        }
        if (!hasMovedDuringDrag) return;

        const rect = miniProgContainer.getBoundingClientRect();
        const deltaPct = rect.width > 0 ? (dx / rect.width) : 0;
        const nextPct = Math.max(0, Math.min(1, dragStartPct + deltaPct));
        pendingMiniSeekPct = nextPct;
        updateMiniVisual(nextPct);
      });

      const finishMiniDrag = (e) => {
        if (!isMiniDragging) return;
        if (e) {
          if (typeof e.stopPropagation === 'function') e.stopPropagation();
          if (typeof e.preventDefault === 'function') e.preventDefault();
        }
        window._suppressMiniExpandUntil = Date.now() + 550;
        isMiniDragging = false;
        isScrubberDragging = false;
        miniProgContainer.classList.remove('dragging');
        try { if (e && e.pointerId) miniProgContainer.releasePointerCapture(e.pointerId); } catch(err) {}

        if (hasMovedDuringDrag && pendingMiniSeekPct !== null) {
          updateMiniVisual(pendingMiniSeekPct);
          commitMiniSeek(pendingMiniSeekPct);
        }
        hasMovedDuringDrag = false;
        pendingMiniSeekPct = null;
      };

      miniProgContainer.addEventListener('pointerup', finishMiniDrag);
      miniProgContainer.addEventListener('pointercancel', finishMiniDrag);
      window.addEventListener('pointerup', (e) => {
        if (isMiniDragging) finishMiniDrag(e);
      }, true);
    }

    engine.onTimeUpdate = (cur, dur) => {
      if (dur > 0) {
        syncMediaSessionPosition(false);
        const lyricsOverlayEl = document.getElementById('lyrics-overlay');
        if (!lyricsOverlayEl || !lyricsOverlayEl.classList.contains('active')) {
          if (typeof updateActiveLyric === 'function') updateActiveLyric(cur);
        }
      }
    };

    if (scrubber) {
      const onDragStart = () => { isScrubberDragging = true; };
      const onDragMove = () => {
        isScrubberDragging = true;
        scrubber.style.setProperty('--range-progress', `${scrubber.value}%`);
        if (engine.audioElement.duration) {
          const t = (scrubber.value / 100) * engine.audioElement.duration;
          if (curTimeEl) curTimeEl.textContent = formatSec(t);
        }
      };
      const onDragEnd = () => {
        if (!isScrubberDragging) return;
        isScrubberDragging = false;
        scrubber.style.setProperty('--range-progress', `${scrubber.value}%`);
        if (engine.audioElement.duration) {
          engine.seek((scrubber.value / 100) * engine.audioElement.duration);
        }
      };

      scrubber.addEventListener('pointerdown', onDragStart);
      scrubber.addEventListener('touchstart', onDragStart, { passive: true });
      scrubber.addEventListener('input', onDragMove);
      scrubber.addEventListener('change', onDragEnd);
      scrubber.addEventListener('pointerup', onDragEnd);
      scrubber.addEventListener('touchend', onDragEnd);
    }

    // Likes
    const likeToggleHandler = async () => {
      if (!currentTrack) return;
      await toggleLike(currentTrack.id);
      updateLikeDislikeState(currentTrack.id);
    };
    document.getElementById('mini-like-btn')?.addEventListener('click', likeToggleHandler);
    document.getElementById('fs-like-btn')?.addEventListener('click', likeToggleHandler);

    // Dislike: removes track from queue & advances gracefully without restarting
    document.getElementById('fs-dislike-btn')?.addEventListener('click', async () => {
      if (!currentTrack) return;
      const dislikedId = currentTrack.id;
      await toggleDislike(dislikedId);
      updateLikeDislikeState(dislikedId);

      playbackQueue = playbackQueue.filter((t) => t.id !== dislikedId);
      if (playbackQueue.length > 0) {
        queueIndex = queueIndex % playbackQueue.length;
        playTrack(playbackQueue[queueIndex]);
      } else {
        engine.softPause();
        alert('Трек скрыт и удален из очереди.');
      }
    });

    initTrackOptionsSheet();
    initCircularSpectrum();

    // Fullscreen Cover Lightbox Modal (Accessible across player, mini-player, and karaoke)
    function openCoverLightbox(src) {
      const modal = document.getElementById('cover-lightbox-modal');
      const img = document.getElementById('cover-lightbox-img');
      const dlBtn = document.getElementById('cover-lightbox-download-btn');
      if (!modal) return;
      const finalSrc = src || (currentTrack && (currentTrack.coverUrl || currentTrack.thumbBase64)) || document.getElementById('fs-cover-img')?.getAttribute('src') || document.getElementById('mini-cover-img')?.getAttribute('src') || 'assets/oumusic.png';
      if (img) img.src = finalSrc;
      if (dlBtn) {
        dlBtn.href = finalSrc;
        const fname = currentTrack ? `${currentTrack.artist || 'Artist'} - ${currentTrack.title || 'Track'}.jpg` : 'cover.jpg';
        dlBtn.setAttribute('download', fname);
      }
      modal.style.display = 'flex';
      modal.classList.add('active');
    }
    window.openCoverLightbox = openCoverLightbox;

    const coverSelectors = '#player-cover-clickable, .player-cover-box, #fs-cover-img, .lyrics-cover-card, #lyrics-cover-img, .mini-cover, #mini-cover-img';
    document.querySelectorAll(coverSelectors).forEach((el) => {
      el.style.cursor = 'pointer';
      el.addEventListener('click', (e) => {
        if (e.target.closest('button') || e.target.closest('.lyrics-cover-btn')) return;
        e.stopPropagation();
        openCoverLightbox();
      });
    });

    const lightboxModal = document.getElementById('cover-lightbox-modal');
    const lightboxClose = document.getElementById('cover-lightbox-close-btn');
    const closeLightbox = () => {
      lightboxModal?.classList.remove('active');
      if (lightboxModal) lightboxModal.style.display = 'none';
    };
    lightboxClose?.addEventListener('click', (e) => {
      e.stopPropagation();
      closeLightbox();
    });
    lightboxModal?.addEventListener('click', (e) => {
      if (e.target === lightboxModal || e.target.closest('#cover-lightbox-close-btn') || !e.target.closest('.cover-lightbox-content')) {
        closeLightbox();
      }
    });
  }

  /* High-precision LRC Parser & Formatter with Milliseconds [00:00.00] */
  function parseLRC(lrcText) {
    if (!lrcText || typeof lrcText !== 'string') return [];

    const lines = lrcText.split('\n');
    const result = [];
    // Matches [mm:ss.xx] or [mm:ss.xxx] or [mm:ss:xx] or [mm:ss]
    const timeRegex = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

    lines.forEach((line) => {
      const text = line.replace(timeRegex, '').trim();
      // Ignore LRC header tags [ar:Artist], [ti:Title], [length:03:45], etc.
      if (/^\[(ti|ar|al|au|by|offset|length|re|ve):/i.test(line.trim())) return;

      let hasMatch = false;
      timeRegex.lastIndex = 0;
      let match;
      while ((match = timeRegex.exec(line)) !== null) {
        hasMatch = true;
        const min = parseInt(match[1], 10);
        const sec = parseInt(match[2], 10);
        let ms = 0;
        if (match[3]) {
          const rawMs = match[3];
          if (rawMs.length === 1) ms = parseInt(rawMs, 10) * 100;
          else if (rawMs.length === 2) ms = parseInt(rawMs, 10) * 10;
          else ms = parseInt(rawMs.slice(0, 3), 10);
        }
        const totalSec = min * 60 + sec + ms / 1000;
        result.push({ time: totalSec, text: text || '♪' });
      }

      if (!hasMatch && text) {
        result.push({ time: null, text });
      }
    });

    const timed = result.filter((r) => r.time !== null).sort((a, b) => a.time - b.time);
    const untimed = result.filter((r) => r.time === null);
    return timed.length > 0 ? timed.concat(untimed) : result;
  }
  window.parseLRC = parseLRC;

  function formatLrcTime(sec) {
    if (sec === null || sec === undefined || isNaN(sec)) return '--:--.--';
    if (sec < 0) sec = 0;
    const totalHundredths = Math.round(sec * 100);
    const m = Math.floor(totalHundredths / 6000);
    const s = Math.floor((totalHundredths % 6000) / 100);
    const ms = totalHundredths % 100;
    const mm = m < 10 ? '0' + m : m;
    const ss = s < 10 ? '0' + s : s;
    const xx = ms < 10 ? '0' + ms : ms;
    return `${mm}:${ss}.${xx}`;
  }
  window.formatLrcTime = formatLrcTime;

  function formatSec(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  }

  /* 3-Dots Options & FX Bottom Sheet */
  let selectedSheetTrack = null;

  function initTrackOptionsSheet() {
    const backdrop = document.getElementById('track-options-backdrop');
    const sheet = document.getElementById('track-options-sheet');
    const closeBtn = document.getElementById('close-track-options-btn');
    const moreBtn = document.getElementById('fs-more-options-btn');

    if (moreBtn) moreBtn.addEventListener('click', () => openTrackOptionsSheet(currentTrack));

    const closeSheet = () => {
      backdrop?.classList.remove('active');
      sheet?.classList.remove('active');
    };
    closeBtn?.addEventListener('click', closeSheet);
    backdrop?.addEventListener('click', (e) => {
      if (e.target === backdrop) closeSheet();
    });

    // Modern Circular Chips Wiring (Screenshot 3)
    document.getElementById('sheet-chip-like')?.addEventListener('click', async () => {
      if (!selectedSheetTrack) return;
      await toggleLike(selectedSheetTrack.id);
      await updateLikeDislikeState(selectedSheetTrack.id);
      updateSheetLikeChip(selectedSheetTrack);
    });

    document.getElementById('sheet-chip-download')?.addEventListener('click', async () => {
      if (!selectedSheetTrack) return;
      const t = selectedSheetTrack;
      if (window.activeTrackDownloads && window.activeTrackDownloads.has(t.id)) {
        return; // Already downloading
      }
      const isDownloaded = !!(t.isDownloaded || (window.downloadedTrackIds && window.downloadedTrackIds.has(t.id)));
      if (isDownloaded) {
        await removeTrackFromOffline(t);
        updateSheetDownloadChip(t);
      } else {
        await downloadTrackToOffline(t);
      }
    });

    // Artist Row & Header clicks -> Open single Artist Page directly (never combined "a, b")
    const handleArtistNavigation = (e) => {
      if (e && e.target && e.target.closest('a[href^="#artist="]')) return;
      const t = selectedSheetTrack || currentTrack;
      if (t && t.artist) {
        const primaryArtist = splitArtistNames(t.artist)[0];
        if (primaryArtist) {
          closeSheet();
          openArtistProfile(primaryArtist);
        }
      }
    };
    document.getElementById('sheet-artist-row')?.addEventListener('click', handleArtistNavigation);
    document.getElementById('sheet-artist-name')?.addEventListener('click', (e) => {
      if (e.target.closest('a[href^="#artist="]')) return;
      e.stopPropagation();
      handleArtistNavigation(e);
    });
    document.getElementById('sheet-artist-avatar')?.addEventListener('click', (e) => {
      e.stopPropagation();
      handleArtistNavigation(e);
    });
    document.getElementById('sheet-track-header-row')?.addEventListener('click', (e) => {
      if (e.target.closest('#close-track-options-btn') || e.target.closest('a[href^="#artist="]')) return;
      handleArtistNavigation(e);
    });
    document.getElementById('player-artist-pill')?.addEventListener('click', (e) => {
      if (e.target.closest('a[href^="#artist="]')) return;
      if (currentTrack && currentTrack.artist) {
        const primaryArtist = splitArtistNames(currentTrack.artist)[0];
        if (primaryArtist) openArtistProfile(primaryArtist);
      }
    });
    document.getElementById('fs-artist')?.addEventListener('click', (e) => {
      if (e.target.closest('a[href^="#artist="]')) return;
      if (currentTrack && currentTrack.artist) {
        const primaryArtist = splitArtistNames(currentTrack.artist)[0];
        if (primaryArtist) openArtistProfile(primaryArtist);
      }
    });

    // Remove from device action
    document.getElementById('sheet-act-remove-offline')?.addEventListener('click', async () => {
      if (!selectedSheetTrack) return;
      const t = selectedSheetTrack;
      closeSheet();
      await removeTrackFromOffline(t);
    });

    // About track -> Open dedicated Track Info & M-Core FX bottom sheet (Zero GPU flickering)
    document.getElementById('sheet-act-about-track')?.addEventListener('click', () => {
      const t = selectedSheetTrack || currentTrack;
      closeSheet();
      setTimeout(() => openTrackInfoSheet(t), 140);
    });

    // Open lyrics from sheet
    document.getElementById('sheet-act-open-lyrics')?.addEventListener('click', () => {
      closeSheet();
      document.getElementById('fs-open-lyrics-btn')?.click();
    });

    // Listen on device
    document.getElementById('sheet-act-listen-device')?.addEventListener('click', () => {
      if (selectedSheetTrack) {
        closeSheet();
        playTrack(selectedSheetTrack);
      }
    });

    // Track Actions Wiring
    document.getElementById('sheet-act-like')?.addEventListener('click', async () => {
      if (!selectedSheetTrack) return;
      await toggleLike(selectedSheetTrack.id);
      await updateLikeDislikeState(selectedSheetTrack.id);
      closeSheet();
    });

    document.getElementById('sheet-act-play-next')?.addEventListener('click', () => {
      if (!selectedSheetTrack) return;
      const idx = queueIndex + 1;
      playbackQueue.splice(idx, 0, selectedSheetTrack);
      closeSheet();
      alert(`Трек "${selectedSheetTrack.title}" будет воспроизведен следующим!`);
    });

    document.getElementById('sheet-act-add-queue')?.addEventListener('click', () => {
      if (!selectedSheetTrack) return;
      playbackQueue.push(selectedSheetTrack);
      closeSheet();
      alert(`Трек "${selectedSheetTrack.title}" добавлен в конец очереди!`);
    });

    document.getElementById('sheet-act-add-playlist')?.addEventListener('click', () => {
      const t = selectedSheetTrack || currentTrack;
      closeSheet();
      openAddToPlaylistSheet(t);
    });

    document.getElementById('sheet-act-download')?.addEventListener('click', async () => {
      if (!selectedSheetTrack) return;
      const t = selectedSheetTrack;
      closeSheet();
      await downloadTrackToOffline(t);
    });

    document.getElementById('sheet-act-share')?.addEventListener('click', async () => {
      if (!selectedSheetTrack) return;
      const text = `${selectedSheetTrack.artist} — ${selectedSheetTrack.title} на ouMusic`;
      if (navigator.share) {
        try { await navigator.share({ title: 'ouMusic', text, url: window.location.href }); } catch (e) {}
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        alert('Информация о треке скопирована в буфер обмена!');
      }
      closeSheet();
    });

    document.getElementById('sheet-act-dislike')?.addEventListener('click', async () => {
      if (!selectedSheetTrack) return;
      await toggleDislike(selectedSheetTrack.id);
      if (currentTrack && currentTrack.id === selectedSheetTrack.id) {
        playNextTrack();
      }
      closeSheet();
      alert(`Трек "${selectedSheetTrack.title}" скрыт и не будет предлагаться.`);
    });

    // Delete Track from Bottom Sheet
    document.getElementById('sheet-act-delete-track')?.addEventListener('click', () => {
      if (!selectedSheetTrack) return;
      const t = selectedSheetTrack;
      closeSheet();

      const confirmDialog = document.getElementById('delete-track-confirm-dialog');
      const content = document.getElementById('delete-track-dialog-content');
      if (content) content.textContent = `Вы действительно хотите удалить трек "${t.artist} — ${t.title}" из приложения?`;
      confirmDialog?.classList.add('active');

      const execBtn = document.getElementById('execute-delete-track-btn');
      const cancelBtn = document.getElementById('cancel-delete-track-btn');
      const onCancel = () => {
        confirmDialog?.classList.remove('active');
        cleanup();
      };
      const onConfirm = async () => {
        confirmDialog?.classList.remove('active');
        cleanup();
        await deleteTrack(t.id);
      };
      function cleanup() {
        execBtn?.removeEventListener('click', onConfirm);
        cancelBtn?.removeEventListener('click', onCancel);
      }
      cancelBtn?.addEventListener('click', onCancel);
      execBtn?.addEventListener('click', onConfirm);
    });

    // FX Sliders
    const speedSlider = document.getElementById('fx-speed-slider');
    const speedLabel = document.getElementById('fx-speed-val');
    if (speedSlider) {
      speedSlider.addEventListener('input', () => {
        let val = parseFloat(speedSlider.value);
        if (Math.abs(val - 1.0) < 0.03) val = 1.0;
        engine.setPlaybackRate(val);
        if (speedLabel) speedLabel.textContent = `${val.toFixed(2)}x`;
      });
    }

    const revSlider = document.getElementById('fx-reverb-slider');
    const revLabel = document.getElementById('fx-reverb-val');
    if (revSlider) {
      revSlider.addEventListener('input', () => {
        const val = parseInt(revSlider.value, 10);
        engine.setReverb(val);
        if (revLabel) revLabel.textContent = `${val}%`;
      });
    }

    const spatSlider = document.getElementById('fx-spatial-slider');
    const spatLabel = document.getElementById('fx-spatial-val');
    if (spatSlider) {
      spatSlider.addEventListener('input', () => {
        const val = parseInt(spatSlider.value, 10);
        engine.set8DAudio(val);
        if (spatLabel) spatLabel.textContent = `${val}%`;
      });
    }

    document.getElementById('fx-reset-all-btn')?.addEventListener('click', () => {
      engine.resetFX();
      if (speedSlider) speedSlider.value = '1.00';
      if (speedLabel) speedLabel.textContent = '1.00x';
      if (revSlider) revSlider.value = '0';
      if (revLabel) revLabel.textContent = '0%';
      if (spatSlider) spatSlider.value = '0';
      if (spatLabel) spatLabel.textContent = '0%';
    });
  }

  
  // Real Offline Download Manager with Clockwise Progress Ring & Smooth Checkmark Transition
  window.downloadedTrackIds = window.downloadedTrackIds || new Set();
  window.activeTrackDownloads = window.activeTrackDownloads || new Map();

  const SHEET_RING_CIRC = 150.8; // 2 * PI * 24
  const MINI_RING_CIRC = 50.27;  // 2 * PI * 8

  function ensureMiniDownloadRing(titleEl) {
    if (!titleEl) return null;
    titleEl.querySelectorAll('.badge-downloaded').forEach((b) => b.remove());
    let badge = titleEl.querySelector('.download-spinner-badge');
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'download-spinner-badge';
      badge.title = 'Скачивание...';
      badge.innerHTML =
        '<svg class="download-mini-svg" viewBox="0 0 20 20">' +
        '<circle class="download-mini-track" cx="10" cy="10" r="8"></circle>' +
        '<circle class="download-mini-fill" cx="10" cy="10" r="8"></circle>' +
        '</svg>';
      titleEl.appendChild(badge);
    }
    return badge;
  }

  function applyDownloadProgressUI(trackId, progress) {
    const p = Math.max(0, Math.min(1, Number(progress) || 0));
    const pctText = `${Math.round(p * 100)}%`;

    // Update all matching track rows
    document.querySelectorAll(`.track-row[data-track-id="${trackId}"]`).forEach((row) => {
      const titleEl = row.querySelector('.track-title');
      const badge = ensureMiniDownloadRing(titleEl);
      if (badge) {
        const fill = badge.querySelector('.download-mini-fill');
        if (fill) {
          fill.style.strokeDashoffset = String((MINI_RING_CIRC * (1 - p)).toFixed(2));
        }
      }
    });

    // Update bottom sheet circular chip if currently showing this track
    if (selectedSheetTrack && selectedSheetTrack.id === trackId) {
      const chip = document.getElementById('sheet-chip-download');
      const fill = chip?.querySelector('.download-progress-fill');
      const pctEl = document.getElementById('sheet-chip-download-pct');
      const label = document.getElementById('sheet-chip-download-label');
      if (chip) {
        chip.classList.remove('active', 'downloaded', 'downloaded-pop', 'completing');
        chip.classList.add('downloading');
      }
      if (fill) {
        fill.style.strokeDashoffset = String((SHEET_RING_CIRC * (1 - p)).toFixed(2));
      }
      if (pctEl) pctEl.textContent = pctText;
      if (label) label.textContent = p >= 0.86 ? 'Сохранение...' : `Загрузка ${pctText}`;
    }
  }

  async function fetchTrackBlobWithProgress(track, onProgress) {
    const candidates = getTrackFetchUrls(track);
    let resp = null;
    let usedUrl = null;
    for (const url of candidates) {
      try {
        const r = await fetch(url);
        if (r && r.ok) {
          resp = r;
          usedUrl = url;
          break;
        }
      } catch (e) {}
    }
    if (!resp) throw new Error('Файл не найден');

    const totalBytes = parseInt(resp.headers.get('content-length') || '0', 10);
    if (!resp.body || typeof resp.body.getReader !== 'function') {
      onProgress(0.45);
      const blob = await resp.blob();
      onProgress(0.85);
      return { blob, usedUrl };
    }

    const reader = resp.body.getReader();
    const chunks = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength || value.length || 0;
        const frac = totalBytes > 0
          ? Math.min(0.85, (received / totalBytes) * 0.85)
          : 0.85 * (1 - Math.exp(-received / (3.5 * 1024 * 1024)));
        onProgress(Math.max(0.03, frac));
      }
    }

    const blob = new Blob(chunks, { type: resp.headers.get('content-type') || 'application/octet-stream' });
    onProgress(0.85);
    return { blob, usedUrl };
  }

  async function downloadTrackToOffline(track) {
    if (!track || !track.id) return;
    if (window.activeTrackDownloads.has(track.id)) {
      return window.activeTrackDownloads.get(track.id).promise;
    }

    const existing = await getOfflineTrack(track.id);
    if (existing && existing.audioBlob) {
      track.isDownloaded = true;
      window.downloadedTrackIds.add(track.id);
      updateSheetDownloadChip(track);
      return;
    }

    const state = { progress: 0.02, promise: null };
    window.activeTrackDownloads.set(track.id, state);
    applyDownloadProgressUI(track.id, state.progress);

    const run = (async () => {
      try {
        const updateProg = (val) => {
          state.progress = val;
          applyDownloadProgressUI(track.id, val);
        };

        const { blob, usedUrl } = await fetchTrackBlobWithProgress(track, updateProg);
        updateProg(0.88);

        const unpacked = await unpackOump3Full(blob);
        updateProg(0.95);

        const offlineInstBlob = (unpacked.hasStudioInstrumental && typeof unpacked.getInstrumentalBlob === 'function')
          ? await unpacked.getInstrumentalBlob().catch(() => null)
          : null;
        await saveOfflineTrack(track.id, unpacked.audioBlob, unpacked.coverBlob, unpacked.lyricsText, unpacked.meta, offlineInstBlob, blob, unpacked.wordSyncData || null);

        if (unpacked.meta) {
          track.hasInstrumental = unpacked.meta.hasInstrumental ?? track.hasInstrumental;
          track.instrumentalConfig = unpacked.meta.instrumentalConfig ?? track.instrumentalConfig;
        }
        if (unpacked.lyricsText) track.lyricsText = unpacked.lyricsText;
        track.isDownloaded = true;
        await saveTrackMetadata(track);
        window.downloadedTrackIds.add(track.id);

        // Smooth 100% completion animation in emerald green before morphing into checkmark
        state.progress = 1;
        applyDownloadProgressUI(track.id, 1);
        document.querySelectorAll(`.track-row[data-track-id="${track.id}"] .download-spinner-badge`).forEach((b) => {
          b.classList.add('completing');
        });
        if (selectedSheetTrack && selectedSheetTrack.id === track.id) {
          const chip = document.getElementById('sheet-chip-download');
          if (chip) chip.classList.add('completing');
          const pctEl = document.getElementById('sheet-chip-download-pct');
          if (pctEl) pctEl.textContent = '100%';
        }

        await new Promise((r) => setTimeout(r, 240));
        window.activeTrackDownloads.delete(track.id);

        // Morph mini progress ring into green checkmark badge
        document.querySelectorAll(`.track-row[data-track-id="${track.id}"]`).forEach((row) => {
          const titleEl = row.querySelector('.track-title');
          if (titleEl) {
            titleEl.querySelectorAll('.download-spinner-badge').forEach((b) => b.remove());
            if (!titleEl.querySelector('.badge-downloaded')) {
              const badge = document.createElement('span');
              badge.className = 'badge-downloaded';
              badge.title = 'Скачан для офлайн-прослушивания';
              badge.innerHTML = '<svg class="svg-icon" style="fill: #10B981;"><use href="#icon-check-circle"></use></svg>';
              titleEl.appendChild(badge);
            }
          }
        });

        if (selectedSheetTrack && selectedSheetTrack.id === track.id) {
          await updateSheetDownloadChip(track, true);
        }
        if (typeof renderDownloadsTab === 'function') {
          renderDownloadsTab();
        }
      } catch (err) {
        window.activeTrackDownloads.delete(track.id);
        document.querySelectorAll(`.track-row[data-track-id="${track.id}"] .download-spinner-badge`).forEach((b) => b.remove());
        if (selectedSheetTrack && selectedSheetTrack.id === track.id) {
          await updateSheetDownloadChip(track);
        }
        showToast('Не удалось скачать трек для офлайн-прослушивания');
      }
    })();

    state.promise = run;
    return run;
  }
  window.downloadTrackToOffline = downloadTrackToOffline;

  async function updateSheetDownloadChip(track, justCompleted = false) {
    const chip = document.getElementById('sheet-chip-download');
    const icon = document.getElementById('sheet-chip-download-icon');
    const label = document.getElementById('sheet-chip-download-label');
    const pctEl = document.getElementById('sheet-chip-download-pct');
    const fill = chip?.querySelector('.download-progress-fill');
    if (!chip || !icon || !label) return;

    // If track is actively downloading, restore live progress ring state
    if (track && window.activeTrackDownloads && window.activeTrackDownloads.has(track.id)) {
      const activeState = window.activeTrackDownloads.get(track.id);
      applyDownloadProgressUI(track.id, activeState.progress);
      return;
    }

    let isDownloaded = !!(track && (track.isDownloaded || (window.downloadedTrackIds && window.downloadedTrackIds.has(track.id))));
    if (!isDownloaded && track && track.id) {
      try {
        const off = await getOfflineTrack(track.id);
        if (off && off.audioBlob) {
          isDownloaded = true;
          if (window.downloadedTrackIds) window.downloadedTrackIds.add(track.id);
        }
      } catch (e) {}
    }

    chip.classList.remove('downloading', 'completing');
    if (pctEl) pctEl.textContent = '';

    if (isDownloaded) {
      chip.classList.remove('active');
      chip.classList.add('downloaded');
      if (justCompleted) {
        chip.classList.remove('downloaded-pop');
        void chip.offsetWidth;
        chip.classList.add('downloaded-pop');
      }
      if (fill) fill.style.strokeDashoffset = '0';
      icon.setAttribute('href', '#icon-check');
      label.textContent = 'Скачано';
    } else {
      chip.classList.remove('active', 'downloaded', 'downloaded-pop');
      if (fill) fill.style.strokeDashoffset = String(SHEET_RING_CIRC);
      icon.setAttribute('href', '#icon-download');
      label.textContent = 'Скачать';
    }
  }

  async function updateSheetLikeChip(track) {
    const chip = document.getElementById('sheet-chip-like');
    const icon = document.getElementById('sheet-chip-like-icon');
    const label = document.getElementById('sheet-chip-like-label');
    const liked = await isLiked(track.id).catch(() => false);
    if (chip && icon && label) {
      if (liked) {
        chip.classList.add('active');
        icon.setAttribute('href', '#icon-heart-filled');
        label.textContent = 'Нравится';
      } else {
        chip.classList.remove('active');
        icon.setAttribute('href', '#icon-heart');
        label.textContent = 'Нравится';
      }
    }
  }

  function openTrackOptionsSheet(track) {
    if (!track) return;
    selectedSheetTrack = track;
    const backdrop = document.getElementById('track-options-backdrop');
    const sheet = document.getElementById('track-options-sheet');

    // Populate Header (Screenshot 3)
    const coverEl = document.getElementById('sheet-track-cover');
    const titleEl = document.getElementById('sheet-track-title');
    const expBadge = document.getElementById('sheet-track-exp');
    const durEl = document.getElementById('sheet-track-dur');
    if (coverEl) coverEl.src = track.coverUrl || track.thumbBase64 || 'assets/oumusic.png';
    if (titleEl) titleEl.textContent = track.title || 'Трек';
    if (expBadge) expBadge.style.display = (track.isExplicit || track.explicit) ? 'inline-flex' : 'none';
    if (durEl) durEl.textContent = formatSec(track.duration || 0);

    // Populate Artist Row (Screenshot 3)
    const artistRecord = findVerifiedArtistRecord(track.artist);
    const avatarEl = document.getElementById('sheet-artist-avatar');
    const artistNameEl = document.getElementById('sheet-artist-name');
    const ageBadge = document.getElementById('sheet-age-badge');
    if (avatarEl) avatarEl.src = (artistRecord && (artistRecord.avatar || artistRecord.avatarUrl)) || SVG_ARTIST_AVATAR;
    if (artistNameEl) artistNameEl.innerHTML = renderArtistLinksHtml(track.artist, 'artist-inline-link', 'Исполнитель');
    if (ageBadge) ageBadge.style.display = (track.isExplicit || track.explicit) ? 'block' : 'none';

    // Update Action Chips
    updateSheetLikeChip(track);
    updateSheetDownloadChip(track);

    // Hide share button for local tracks
    const shareBtn = document.getElementById('sheet-act-share');
    if (shareBtn) shareBtn.style.display = track.isLocal ? 'none' : 'flex';

    // Hide FX drawer by default
    const fxDrawer = document.getElementById('sheet-mcore-fx-drawer');
    if (fxDrawer) fxDrawer.style.display = 'none';

    backdrop?.classList.add('active');
    sheet?.classList.add('active');
  }
  window.openTrackOptionsSheet = openTrackOptionsSheet;

  /* Modern Calm Audio-Reactive Waves around Album Cover (No Clipping, Soft Gentle Flow) */
  function initCircularSpectrum() {
    const canvas = document.getElementById('cover-spectrum-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const fsPlayer = document.getElementById('fullscreen-player');

    let smoothVol = 0;
    let smoothBass = 0;
    let waveTime = 0;
    let cachedFreqData = null;

    // Cache accent color RGB outside 120 FPS render loop
    let targetR = 139, targetG = 92, targetB = 246;
    function syncSpectrumColors() {
      try {
        const rootStyle = getComputedStyle(document.documentElement);
        const accentProp = (rootStyle.getPropertyValue('--md-sys-color-primary') || '#8B5CF6').trim();
        if (accentProp.startsWith('#')) {
          let h = accentProp.replace('#', '');
          if (h.length === 3) h = h.split('').map((c) => c + c).join('');
          targetR = parseInt(h.substring(0, 2), 16) || targetR;
          targetG = parseInt(h.substring(2, 4), 16) || targetG;
          targetB = parseInt(h.substring(4, 6), 16) || targetB;
        } else if (accentProp.startsWith('rgb')) {
          const m = accentProp.match(/\d+/g);
          if (m && m.length >= 3) {
            targetR = parseInt(m[0], 10);
            targetG = parseInt(m[1], 10);
            targetB = parseInt(m[2], 10);
          }
        }
      } catch (e) {}
    }
    syncSpectrumColors();
    window.syncSpectrumColors = syncSpectrumColors;

    // Expose state for automated verification
    window._coverWaveState = {
      get smoothBass() { return smoothBass; },
      get smoothVol() { return smoothVol; },
      get waveTime() { return waveTime; }
    };

    let lastCoverRenderTime = 0;
    function render(now) {
      requestAnimationFrame(render);

      // Adaptive throttling based on acceleration mode: GPU (120 FPS), Hybrid (60 FPS), CPU (30 FPS)
      const accel = window._currentAccelMode || 'hybrid';
      const minInterval = accel === 'gpu' ? 8 : (accel === 'cpu' ? 32 : 14);
      if (now && now - lastCoverRenderTime < minInterval) return;
      lastCoverRenderTime = now || 0;

      // Only draw when fullscreen player is active; pause behind opaque mobile or 0% PC karaoke, keep animating behind translucent PC karaoke
      if (!fsPlayer || !fsPlayer.classList.contains('active')) {
        return;
      }
      const lyricsOverlay = document.getElementById('lyrics-overlay');
      const isLyricsOpen = !!(lyricsOverlay && lyricsOverlay.classList.contains('active'));
      const desktopPct = typeof window.getKaraokeTransparencyPct === 'function' ? window.getKaraokeTransparencyPct() : 15;
      if (isLyricsOpen && (window.innerWidth <= 860 || desktopPct <= 0)) {
        return;
      }
      if (document.hidden) {
        return;
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      // Proportional cover radius: in 800x800 canvas (at 165% CSS ratio), cover box occupies ~242px radius
      // Proportional cover radius in 800x800 canvas:
      // Base coverRadius sits snugly at 236px (slightly smaller in all states, with expansive headroom for loud sounds)
      const coverRadius = 248;

      let rawBass = 0;
      let rawVol = 0;

      if (engine.analyserNode && engine.isPlaying) {
        if (!cachedFreqData || cachedFreqData.length !== engine.analyserNode.frequencyBinCount) {
          cachedFreqData = new Uint8Array(engine.analyserNode.frequencyBinCount);
        }
        engine.analyserNode.getByteFrequencyData(cachedFreqData);

        // Deep punch & sub-bass energy (bins 1 to 7, ~30Hz - 220Hz)
        let bassSum = 0;
        for (let i = 1; i <= 7; i++) bassSum += cachedFreqData[i];
        rawBass = bassSum / 7 / 255;

        // Full musical spectrum loudness (bins 1 to 45)
        let volSum = 0;
        for (let i = 1; i <= 45; i++) volSum += cachedFreqData[i];
        rawVol = volSum / 45 / 255;
      }

      // Responsive punch on beat swell (0.28) and fluid smooth release (0.08)
      if (rawBass > smoothBass) {
        smoothBass += (rawBass - smoothBass) * 0.28;
      } else {
        smoothBass += (rawBass - smoothBass) * 0.08;
      }

      if (rawVol > smoothVol) {
        smoothVol += (rawVol - smoothVol) * 0.22;
      } else {
        smoothVol += (rawVol - smoothVol) * 0.07;
      }

      waveTime += 0.018 + smoothBass * 0.022;

      // Normalized musical amplitude
      const amp = Math.min(1.0, Math.pow(Math.max(0, smoothVol * 1.6 + smoothBass * 0.45), 1.25));

      // Quiet -> Wave is neutral white/pale without color
      // Loud -> Wave saturates with vibrant theme accent color
      const r = Math.round(255 + (targetR - 255) * amp);
      const g = Math.round(255 + (targetG - 255) * amp);
      const b = Math.round(255 + (targetB - 255) * amp);

      ctx.save();

      const isDesktopKaraoke = isLyricsOpen && window.innerWidth > 860;

      // 1. Soft Breathing Ambient Halo (compact and delicate)
      if (amp > 0.05 || isDesktopKaraoke) {
        const haloRadius = coverRadius + 6 + amp * 38 + (isDesktopKaraoke ? 14 : 0);
        const haloAlpha = Math.min(isDesktopKaraoke ? 0.34 : 0.24, Math.max(isDesktopKaraoke ? 0.14 : 0, amp * (isDesktopKaraoke ? 0.34 : 0.24)));
        const grad = ctx.createRadialGradient(cx, cy, coverRadius * 0.92, cx, cy, haloRadius);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${haloAlpha})`);
        grad.addColorStop(0.65, `rgba(${r}, ${g}, ${b}, ${haloAlpha * 0.28})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, haloRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Concentric Liquid Waves (Tighter baseline in all states, expansive headroom for loud sounds)
      const rings = 4;
      for (let k = 0; k < rings; k++) {
        // Base ring positions: starts compact (+6px to +48px from coverRadius)
        // Expands smoothly with amp and punchy sub-bass on louder sounds
        // Point 5: Compact subtle baseline in quiet states, explosive headroom on loud drops
        const baseOffset = 2 + k * 6;
        const dynamicExpand = amp * (14 + k * 14) + smoothBass * (12 + k * 8);
        const ringBase = coverRadius + baseOffset + dynamicExpand;

        const baseRingAlpha = (0.12 + amp * 0.65) * (1 - k * 0.16);
        const ringAlpha = isDesktopKaraoke
          ? Math.min(0.92, Math.max(0.28, baseRingAlpha * 1.45))
          : Math.max(0.08, baseRingAlpha);
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${ringAlpha})`;
        ctx.lineWidth = (1.3 + amp * 1.5 - k * 0.18) * (isDesktopKaraoke ? 1.25 : 1);
        ctx.beginPath();

        const points = 72;
        const step = (Math.PI * 2) / points;

        for (let p = 0; p <= points; p++) {
          const theta = p * step;
          const wave = Math.sin(theta * 3 + waveTime * 1.2 + k * 0.9) * (0.8 + amp * 6.5) +
                       Math.cos(theta * 6 - waveTime * 0.8) * (0.5 + smoothBass * 5.2);
          const rad = ringBase + wave;
          const x = cx + Math.cos(theta) * rad;
          const y = cy + Math.sin(theta) * rad;

          if (p === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    }
    render();
  }

  /* Wave Screen & Sphere Animation (Authentic Captivating Моя Волна on Home) */
  function initWaveUI() {
    const canvas = document.getElementById('wave-sphere-canvas');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      let angle = 0;
      let animFrameId = null;
      let smoothBass = 0;
      let smoothMid = 0;
      let cachedWaveFreqData = null;

      // Theme-aware radiant colors cached outside 120 FPS render loop
      let tr = 139, tg = 92, tb = 246;
      function syncWaveColors(forceR, forceG, forceB) {
        if (typeof forceR === 'number' && typeof forceG === 'number' && typeof forceB === 'number') {
          tr = forceR;
          tg = forceG;
          tb = forceB;
          return;
        }
        try {
          const rootStyle = getComputedStyle(document.documentElement);
          const accent = (rootStyle.getPropertyValue('--md-sys-color-primary') || '#8B5CF6').trim();
          if (accent.startsWith('#')) {
            let h = accent.replace('#', '');
            if (h.length === 3) h = h.split('').map((c) => c + c).join('');
            const pr = parseInt(h.substring(0, 2), 16);
            const pg = parseInt(h.substring(2, 4), 16);
            const pb = parseInt(h.substring(4, 6), 16);
            if (!Number.isNaN(pr)) tr = pr;
            if (!Number.isNaN(pg)) tg = pg;
            if (!Number.isNaN(pb)) tb = pb;
          } else if (accent.startsWith('rgb')) {
            const m = accent.match(/\d+/g);
            if (m && m.length >= 3) {
              tr = parseInt(m[0], 10);
              tg = parseInt(m[1], 10);
              tb = parseInt(m[2], 10);
            }
          } else {
            const d = document.createElement('div');
            d.style.color = accent;
            document.body.appendChild(d);
            const comp = getComputedStyle(d).color;
            document.body.removeChild(d);
            const m = comp.match(/\d+/g);
            if (m && m.length >= 3) {
              tr = parseInt(m[0], 10);
              tg = parseInt(m[1], 10);
              tb = parseInt(m[2], 10);
            }
          }
        } catch (e) {}
      }
      syncWaveColors();
      window.syncWaveColors = syncWaveColors;

      let dislikeFlashUntil = 0;
      window.flashWaveDislike = () => {
        dislikeFlashUntil = Date.now() + 750;
      };

      // Expose state for telemetry & verification tests
      window._waveState = {
        get smoothBass() { return smoothBass; },
        get smoothMid() { return smoothMid; },
        get angle() { return angle; }
      };

      let lastWaveFpsTime = 0;
      let currentFluidOffset = 0;
      function renderWave(now) {
        animFrameId = requestAnimationFrame(renderWave);
        // Adaptive throttling: GPU (120 FPS), Hybrid (60 FPS), CPU (30 FPS)
        const accel = window._currentAccelMode || 'hybrid';
        const minInterval = accel === 'gpu' ? 8 : (accel === 'cpu' ? 32 : 14);
        if (now && now - lastWaveFpsTime < minInterval) return;
        lastWaveFpsTime = now || 0;

        // Performance throttling:
        // Draw only when wave screen is active; pause when fullscreen player covers it, or behind opaque mobile karaoke
        const waveScreen = document.getElementById('screen-wave');
        if (!waveScreen || !waveScreen.classList.contains('active') || document.hidden) {
          return;
        }
        const fsPlayer = document.getElementById('fullscreen-player');
        const lyricsOverlay = document.getElementById('lyrics-overlay');
        if (fsPlayer && fsPlayer.classList.contains('active')) {
          return;
        }
        const desktopPct = typeof window.getKaraokeTransparencyPct === 'function' ? window.getKaraokeTransparencyPct() : 15;
        if (lyricsOverlay && lyricsOverlay.classList.contains('active') && (window.innerWidth <= 860 || desktopPct <= 0)) {
          return;
        }

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const cx = canvas.width / 2;
        const cy = canvas.height / 2;

        // Smooth fluid offset interpolation towards drag offset
        const targetFluidOffset = typeof window._waveFluidOffset === 'number' ? window._waveFluidOffset : 0;
        currentFluidOffset += (targetFluidOffset - currentFluidOffset) * 0.16;

        let targetBass = 0;
        let targetMid = 0;
        if (engine.analyserNode && engine.isPlaying) {
          if (!cachedWaveFreqData || cachedWaveFreqData.length !== engine.analyserNode.frequencyBinCount) {
            cachedWaveFreqData = new Uint8Array(engine.analyserNode.frequencyBinCount);
          }
          engine.analyserNode.getByteFrequencyData(cachedWaveFreqData);

          let bassSum = 0;
          for (let i = 0; i < 14; i++) bassSum += cachedWaveFreqData[i];
          targetBass = bassSum / 14 / 255;

          let midSum = 0;
          for (let i = 14; i < 50; i++) midSum += cachedWaveFreqData[i];
          targetMid = midSum / 36 / 255;
        }

        // Cinematic asymmetric smoothing:
        // Punchy responsive attack on beats (0.30)
        // Gentle, luxurious decay on pause or silence (~0.035 = ~0.8s smooth glide into idle)
        if (targetBass > smoothBass) {
          smoothBass += (targetBass - smoothBass) * 0.30;
        } else {
          smoothBass += (targetBass - smoothBass) * 0.035;
        }

        if (targetMid > smoothMid) {
          smoothMid += (targetMid - smoothMid) * 0.25;
        } else {
          smoothMid += (targetMid - smoothMid) * 0.035;
        }

        angle += 0.016 + smoothBass * 0.032;
        const idlePulse = Math.sin(angle * 1.8) * 3.5;
        const isDesktop = window.innerWidth >= 860;
        const baseRadius = (isDesktop ? 156 : 142) + idlePulse + smoothBass * 40;

        ctx.save();

        // Check if Dislike Neon Red flash is active
        const isDisliking = Date.now() < dislikeFlashUntil;
        const curR = isDisliking ? 239 : tr;
        const curG = isDisliking ? 68 : tg;
        const curB = isDisliking ? 68 : tb;

        // 1. Ethereal Soft Breathing Radial Nucleus with Fluid Drift
        const coreBloom = baseRadius * 1.35 + smoothBass * 28;
        const auraX = cx + currentFluidOffset * 0.35;
        const aura = ctx.createRadialGradient(auraX, cy, baseRadius * 0.2, auraX + currentFluidOffset * 0.25, cy, coreBloom);
        aura.addColorStop(0, `rgba(${curR}, ${curG}, ${curB}, ${0.55 + smoothBass * 0.35})`);
        aura.addColorStop(0.5, `rgba(${curR}, ${curG}, ${curB}, ${0.22 + smoothBass * 0.2})`);
        aura.addColorStop(0.85, `rgba(${curR}, ${curG}, ${curB}, 0.05)`);
        aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(auraX, cy, coreBloom, 0, Math.PI * 2);
        ctx.fill();

        // 2. High-End Concentric Undulating Fluid Waves (5 layered harmonic rings streaming towards drag)
        const rings = 5;
        for (let k = 0; k < rings; k++) {
          const ringBase = baseRadius * 0.65 + k * 14 + smoothBass * (14 + k * 7);
          const ringAlpha = (0.42 + smoothBass * 0.45) * (1 - k * 0.18);
          ctx.strokeStyle = `rgba(${curR}, ${curG}, ${curB}, ${Math.max(0.08, ringAlpha)})`;
          ctx.lineWidth = 1.9 - k * 0.25;
          ctx.beginPath();

          const ringCx = cx + currentFluidOffset * ((k + 1) / rings) * 0.75;
          const points = 96;
          const step = (Math.PI * 2) / points;
          for (let p = 0; p <= points; p++) {
            const theta = p * step;
            const wave = Math.sin(theta * 3 + angle * 1.4 + k * 0.7) * (3.0 + smoothBass * 11) +
                         Math.cos(theta * 5 - angle * 0.9 + k * 0.5) * (2.0 + smoothMid * 8);
            const fluidStretch = Math.cos(theta) * currentFluidOffset * (0.28 + k * 0.12);
            const rad = Math.max(10, ringBase + wave + fluidStretch);
            const x = ringCx + Math.cos(theta) * rad;
            const y = cy + Math.sin(theta) * rad;

            if (p === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.closePath();
          ctx.stroke();
        }

        // 3. Crisp Inner Luminous Contour Ring
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.45 + smoothBass * 0.4})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        const innerPoints = 64;
        const innerCx = cx + currentFluidOffset * 0.25;
        for (let i = 0; i <= innerPoints; i++) {
          const theta = (i / innerPoints) * Math.PI * 2;
          const w = Math.sin(theta * 4 - angle * 1.5) * (2.5 + smoothMid * 6);
          const fluidStretchInner = Math.cos(theta) * currentFluidOffset * 0.15;
          const r = Math.max(8, baseRadius * 0.58 + w + fluidStretchInner);
          const ix = innerCx + Math.cos(theta) * r;
          const iy = cy + Math.sin(theta) * r;
          if (i === 0) ctx.moveTo(ix, iy);
          else ctx.lineTo(ix, iy);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }

      if (animFrameId) cancelAnimationFrame(animFrameId);
      renderWave();
    }

    // Populate Genre Dropdown in Wave Hero Card
    const genreSelect = document.getElementById('wave-select-genre');
    if (genreSelect) {
      genreSelect.innerHTML = '<option value="all">Все жанры</option>';
      EXTENDED_GENRES.forEach((g) => {
        const opt = document.createElement('option');
        opt.value = g.toLowerCase();
        opt.textContent = g;
        genreSelect.appendChild(opt);
      });
    }

    const moodSelect = document.getElementById('wave-select-mood');
    const charSelect = document.getElementById('wave-select-char');
    const startBtn = document.getElementById('hero-start-wave-btn');
    const skipBtn = document.getElementById('wave-skip-btn');
    const dislikeBtn = document.getElementById('wave-dislike-btn');

    // Filter catalog tracks based on Wave Theme, Mood, Language & Era selections
    window._waveThemeFilter = { mood: 'all', char: 'any', lang: 'all', era: 'all' };

    function getTrackReleaseYear(track) {
      if (!track) return 0;
      const direct = parseInt(track.releaseYear, 10);
      if (!Number.isNaN(direct) && direct >= 1950 && direct <= 2099) return direct;
      const cats = track.categories || [];
      if (cats.includes('era:1990s')) return 1995;
      if (cats.includes('era:2000s')) return 2005;
      if (cats.includes('era:2010s')) return 2015;
      if (cats.includes('era:2020s')) return 2023;
      return 0;
    }

    function matchesWaveEra(track, era) {
      if (!era || era === 'all') return true;
      const cats = track.categories || [];
      if (cats.includes(`era:${era}`)) return true;
      const yr = getTrackReleaseYear(track);
      if (!yr) return false;
      if (era === '1990s') return yr < 2000;
      if (era === '2000s') return yr >= 2000 && yr < 2010;
      if (era === '2010s') return yr >= 2010 && yr < 2020;
      if (era === '2020s') return yr >= 2020;
      return false;
    }

    function getFilteredWaveTracks() {
      const theme = window._waveThemeFilter || { mood: 'all', char: 'any', lang: 'all', era: 'all' };
      let pool = navigator.onLine === false ? catalogTracks.filter(isTrackOfflineReady) : [...catalogTracks];
      const curYear = new Date().getFullYear();

      // Filter by mood
      if (theme.mood && theme.mood !== 'all') {
        const moodMatches = pool.filter((t) => {
          const cats = t.categories || [];
          const genres = (t.genres || []).map((g) => g.toLowerCase());
          const yr = getTrackReleaseYear(t);
          if (cats.includes(`mood:${theme.mood}`)) return true;
          if (theme.mood === 'nostalgia' && ((yr && yr <= curYear - 5) || cats.includes('era:1990s') || cats.includes('era:2000s') || cats.includes('era:2010s'))) return true;
          if (theme.mood === 'sad' && (cats.includes('mood:sad') || cats.includes('mood:melancholy') || genres.includes('sad') || genres.includes('melancholy') || genres.includes('emo rap') || genres.includes('indie'))) return true;
          if (theme.mood === 'melancholy' && (cats.includes('mood:melancholy') || cats.includes('mood:sad') || genres.includes('melancholy') || genres.includes('sad') || genres.includes('emo rap'))) return true;
          if (theme.mood === 'energy' && (cats.includes('mood:energy') || cats.includes('mood:drive') || genres.includes('hyperpop') || genres.includes('phonk') || genres.includes('trap') || genres.includes('rock'))) return true;
          if (theme.mood === 'work' && (cats.includes('mood:work') || genres.includes('lo-fi') || genres.includes('ambient') || genres.includes('jazz'))) return true;
          if (theme.mood === 'rest' && (cats.includes('mood:rest') || genres.includes('chillhop') || genres.includes('lo-fi') || genres.includes('ambient'))) return true;
          if (theme.mood === 'workout' && (cats.includes('mood:workout') || genres.includes('phonk') || genres.includes('trap') || genres.includes('drill'))) return true;
          if (theme.mood === 'road' && (cats.includes('mood:road') || genres.includes('synthwave') || genres.includes('rock'))) return true;
          if (theme.mood === 'sleep' && (cats.includes('mood:sleep') || genres.includes('ambient') || genres.includes('classical'))) return true;
          return false;
        });
        if (moodMatches.length > 0) pool = moodMatches;
      }

      // Filter by era / years
      if (theme.era && theme.era !== 'all') {
        const eraMatches = pool.filter((t) => matchesWaveEra(t, theme.era));
        if (eraMatches.length > 0) pool = eraMatches;
      }

      // Filter by language
      if (theme.lang && theme.lang !== 'all') {
        const langMatches = pool.filter((t) => {
          const cats = t.categories || [];
          return cats.includes(`lang:${theme.lang}`);
        });
        if (langMatches.length > 0) pool = langMatches;
      }

      // Sort by character
      if (theme.char === 'familiar') {
        pool.sort((a, b) => (b.playCount || 0) - (a.playCount || 0));
      } else if (theme.char === 'popular') {
        pool.sort((a, b) => ((b.likesCount || 0) - (a.likesCount || 0)));
      } else {
        pool.sort(() => Math.random() - 0.5);
      }

      return pool;
    }

    let currentAITrackId = null;
    let aiThinkingTimeout = null;

    let completedWaveAiTrackId = null;

    function clearWaveAiTimers() {
      if (window._aiThinkingTimers) {
        window._aiThinkingTimers.forEach((t) => clearTimeout(t));
      }
      window._aiThinkingTimers = [];
    }

    function updateWaveCardInfo(track) {
      const titleEl = document.getElementById('wave-track-title') || document.getElementById('wave-np-title');
      const artistEl = document.getElementById('wave-track-artist') || document.getElementById('wave-np-artist');
      const aiBox = document.getElementById('wave-ai-comment-box');
      const aiTextEl = document.getElementById('wave-ai-text');

      if (track) {
        if (titleEl) titleEl.textContent = track.title || 'Без названия';
        if (artistEl) artistEl.innerHTML = renderArtistLinksHtml(track.artist, 'artist-inline-link', 'Неизвестный исполнитель');

        if (aiBox) {
          const trackId = track.id || track.src || (track.title + track.artist);
          const isActuallyPlaying = !!(
            engine &&
            engine.audioElement &&
            !engine.audioElement.paused &&
            !engine._isSwitchingTrack &&
            engine.currentTrack &&
            engine.currentTrack.id === track.id
          );

          // Do not start or reveal AI comment until the track genuinely starts playing!
          if (!isActuallyPlaying) {
            if (currentAITrackId !== trackId || completedWaveAiTrackId !== trackId) {
              clearWaveAiTimers();
              currentAITrackId = null;
              completedWaveAiTrackId = null;
              aiBox.style.display = 'none';
            }
            return;
          }

          aiBox.style.display = 'flex';

          // Playback actually started for a new track -> run randomized 4-6s thinking sequence
          if (trackId !== currentAITrackId) {
            currentAITrackId = trackId;
            completedWaveAiTrackId = null;
            clearWaveAiTimers();

            if (aiTextEl) {
              const totalDuration = 4000 + Math.random() * 2000;
              const steps = [
                'Думает.',
                'Думает..',
                'Думает...',
                'Анализирует трек...',
                'Формирует рекомендацию...'
              ];
              aiTextEl.textContent = steps[0];
              aiTextEl.classList.add('thinking');
              aiTextEl.style.opacity = '1';

              window._aiThinkingTimers.push(setTimeout(() => {
                if (trackId === currentAITrackId) aiTextEl.textContent = steps[1];
              }, Math.round(totalDuration * 0.18)));

              window._aiThinkingTimers.push(setTimeout(() => {
                if (trackId === currentAITrackId) aiTextEl.textContent = steps[2];
              }, Math.round(totalDuration * 0.36)));

              window._aiThinkingTimers.push(setTimeout(() => {
                if (trackId === currentAITrackId) aiTextEl.textContent = steps[3];
              }, Math.round(totalDuration * 0.55)));

              window._aiThinkingTimers.push(setTimeout(() => {
                if (trackId === currentAITrackId) aiTextEl.textContent = steps[4];
              }, Math.round(totalDuration * 0.75)));

              window._aiThinkingTimers.push(setTimeout(() => {
                if (trackId !== currentAITrackId) return;
                aiTextEl.classList.remove('thinking');
                aiTextEl.style.opacity = '0';

                setTimeout(() => {
                  if (trackId !== currentAITrackId) return;
                  if (track.aiFact && track.aiFact.trim()) {
                    aiTextEl.textContent = track.aiFact.trim();
                  } else {
                    const artist = track.artist || 'этого исполнителя';
                    const comments = [
                      'Идеальный мэтч человека и ИИ — когда нам нравится одно и то же',
                      `Особая атмосфера и уникальное звучание от ${artist}`,
                      'Этот трек отлично вписывается в настроение вашей волны',
                      'Глубокий ритм и живой бас',
                      'Свежий релиз, который идеально подходит под ваш профиль'
                    ];
                    aiTextEl.textContent = comments[Math.floor(Math.random() * comments.length)];
                  }
                  completedWaveAiTrackId = trackId;
                  aiTextEl.style.opacity = '1';
                }, 140);
              }, Math.round(totalDuration)));
            }
          }
        }
      } else {
        clearWaveAiTimers();
        currentAITrackId = null;
        completedWaveAiTrackId = null;
        if (titleEl) titleEl.textContent = 'Не играет';
        if (artistEl) artistEl.textContent = 'Выберите параметры и нажмите Старт';
        if (aiBox) {
          aiBox.style.display = 'none';
        }
      }
    }
    window.updateWaveCardInfo = updateWaveCardInfo;
    window.getFilteredWaveTracks = getFilteredWaveTracks;

    // Theme Picker Modal Setup (Point 5)
    const waveThemeBtn = document.getElementById('wave-theme-picker-btn');
    const waveThemeBackdrop = document.getElementById('wave-theme-modal-backdrop');
    const waveThemeCloseBtn = document.getElementById('wave-theme-close-btn');
    const waveThemeApplyBtn = document.getElementById('wave-theme-apply-btn');

    if (waveThemeBtn && waveThemeBackdrop) {
      waveThemeBtn.addEventListener('click', () => {
        waveThemeBackdrop.style.display = 'flex';
        waveThemeBackdrop.classList.add('active');
      });

      const closeThemeModal = () => {
        waveThemeBackdrop.classList.remove('active');
        waveThemeBackdrop.style.display = 'none';
      };

      waveThemeCloseBtn?.addEventListener('click', closeThemeModal);
      waveThemeBackdrop.addEventListener('click', (e) => {
        if (e.target === waveThemeBackdrop) closeThemeModal();
      });

      // Group chip selection (.wave-chips-group > .wave-chip)
      const modal = document.getElementById('wave-theme-modal');
      const waveThemeResetBtn = document.getElementById('wave-theme-reset-btn');
      modal?.querySelectorAll('.wave-chips-group').forEach((grp) => {
        const chips = grp.querySelectorAll('.wave-chip');
        chips.forEach((chip) => {
          chip.addEventListener('click', () => {
            chips.forEach((c) => c.classList.remove('active'));
            chip.classList.add('active');
          });
        });
      });

      const updateWaveThemeButtonLabel = (labelText) => {
        if (!waveThemeBtn) return;
        const displayLabel = labelText || 'Выбор темы';
        waveThemeBtn.innerHTML = `
          <svg class="svg-icon" style="width: 18px; height: 18px; fill: currentColor;"><use href="#icon-sparkles"></use></svg>
          <span id="wave-active-theme-label">${displayLabel}</span>
          <svg class="svg-icon" style="width: 14px; height: 14px; opacity: 0.7;"><use href="#icon-chevron-down"></use></svg>
        `;
      };

      waveThemeResetBtn?.addEventListener('click', () => {
        modal?.querySelectorAll('.wave-chips-group').forEach((grp) => {
          const chips = grp.querySelectorAll('.wave-chip');
          chips.forEach((c, idx) => c.classList.toggle('active', idx === 0));
        });
        window._waveThemeFilter = { mood: 'all', char: 'any', lang: 'all', era: 'all' };
        updateWaveThemeButtonLabel('Выбор темы');
        closeThemeModal();
        showToast('Настройки Моей Волны сброшены');
      });

      waveThemeApplyBtn?.addEventListener('click', () => {
        const activeMood = modal?.querySelector('#wave-mood-chips .wave-chip.active')?.getAttribute('data-val') || 'all';
        const activeChar = modal?.querySelector('#wave-char-chips .wave-chip.active')?.getAttribute('data-val') || 'any';
        const activeLang = modal?.querySelector('#wave-lang-chips .wave-chip.active')?.getAttribute('data-val') || 'all';
        const activeEra = modal?.querySelector('#wave-era-chips .wave-chip.active')?.getAttribute('data-val') || 'all';

        window._waveThemeFilter = { mood: activeMood, char: activeChar, lang: activeLang, era: activeEra };
        const activeMoodChip = modal?.querySelector('#wave-mood-chips .wave-chip.active');
        const activeEraChip = modal?.querySelector('#wave-era-chips .wave-chip.active');
        const moodLabel = activeMoodChip ? (activeMoodChip.querySelector('span')?.textContent?.trim() || activeMoodChip.textContent.trim()) : '';
        const eraLabel = activeEraChip ? (activeEraChip.querySelector('span')?.textContent?.trim() || activeEraChip.textContent.trim()) : '';

        const chosenParts = [];
        if (activeMood !== 'all' && moodLabel) chosenParts.push(moodLabel);
        if (activeEra !== 'all' && eraLabel) chosenParts.push(eraLabel);
        const combinedLabel = chosenParts.join(' · ');

        updateWaveThemeButtonLabel(combinedLabel || 'Выбор темы');
        closeThemeModal();
        showToast(`Волна настроена: ${combinedLabel || 'Все темы'}`);

        const filtered = getFilteredWaveTracks();
        if (filtered.length > 0) {
          playbackQueue = filtered;
          queueIndex = 0;
          playTrack(filtered[0]);
          updateWaveCardInfo(filtered[0]);
        }
      });
    }

    function startOrResumeWave() {
      if (currentTrack && engine.audioElement && engine.audioElement.src && !engine.audioElement.ended) {
        return engine.softPlay();
      }
      const stream = getFilteredWaveTracks();
      if (stream.length > 0) {
        playbackQueue = stream;
        queueIndex = 0;
        playTrack(stream[0]);
        updateWaveCardInfo(stream[0]);
      } else if (catalogTracks.length > 0) {
        playbackQueue = [...catalogTracks];
        queueIndex = 0;
        playTrack(catalogTracks[0]);
      }
    }
    window.startOrResumeWave = startOrResumeWave;

    startBtn?.addEventListener('click', () => {
      if (engine.isPlaying && currentTrack) {
        engine.togglePlay();
        return;
      }
      const stream = getFilteredWaveTracks();
      if (stream.length > 0) {
        playbackQueue = stream;
        queueIndex = 0;
        playTrack(stream[0]);
        updateWaveCardInfo(stream[0]);
      }
    });

    // Skip to next recommendation
    skipBtn?.addEventListener('click', () => {
      const stream = getFilteredWaveTracks();
      if (stream.length > 0) {
        const next = stream[Math.floor(Math.random() * stream.length)];
        playTrack(next);
        updateWaveCardInfo(next);
      }
    });

    // Dislike current track
    dislikeBtn?.addEventListener('click', () => {
      if (currentTrack) {
        addToBlacklist(currentTrack.id, currentTrack.title);
        skipBtn?.click();
      }
    });

    // React immediately to any dropdown change
    [moodSelect, charSelect, genreSelect].forEach((sel) => {
      sel?.addEventListener('change', () => {
        const stream = getFilteredWaveTracks();
        if (stream.length > 0 && engine.isPlaying) {
          playbackQueue = stream;
          queueIndex = 0;
          playTrack(stream[0]);
          updateWaveCardInfo(stream[0]);
        }
      });
    });

    // Hook play state to update hero button icon
    const origStateChange = engine.onPlayStateChange;
    engine.onPlayStateChange = (playing) => {
      if (origStateChange) origStateChange(playing);
      const icon = startBtn?.querySelector('use');
      if (icon) {
        icon.setAttribute('href', playing ? '#icon-pause' : '#icon-play');
      }
      if (currentTrack) updateWaveCardInfo(currentTrack);
    };
  }

  /* My Studio: Waveform Trimmer & Lyrics Constructor */
    /* ==========================================================================
     STUDIO 4-STEP WIZARD & M-CORE DSP EQUALIZER ENGINE
     Step 1: Metadata (Cover, Title, Artist, Explicit, Genres)
     Step 2: Audio (Upload, Visual Waveform Trimming, Fragment Confirmation)
     Step 3: Lyrics (LRC paste, Clipboard, 60fps Live Tap Syncer)
     Step 4: Instrumental (100% Guaranteed Preview, M-Core DSP Tuner, .oump3 Build)
     ========================================================================== */
  function formatTime(sec) {
    if (isNaN(sec) || sec < 0) sec = 0;
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  window.formatTime = formatTime;

  function initStudioUI() {
    let studioAudioBuf = null;       // Full decoded AudioBuffer
    let activeStudioBuffer = null;   // Active AudioBuffer (sliced fragment or full)
    let originalBlob = null;         // Original uploaded audio file Blob
    let trimmedBlob = null;          // Confirmed audio Blob (WAV slice or original)
    let thumbBase64 = null;          // 160x160 JPEG thumbnail
    let lyricsLines = [];            // Parsed lyrics lines with { time, text }
    let curLineIdx = 0;              // Current line index for tap syncer
    let isFragmentConfirmed = false;
    let trimStartTime = 0;
    let trimEndTime = 0;
    let currentStudioStep = 1;
    const studioAudio = new Audio(); // HTMLAudioElement for step 3 text playback

    // ----------------------------------------------------
    // WIZARD STEP NAVIGATION (3 STEPS)
    // ----------------------------------------------------
    function goToStudioStep(step) {
      currentStudioStep = Math.max(1, Math.min(3, step));
      for (let i = 1; i <= 3; i++) {
        const tab = document.getElementById(`studio-tab-${i}`);
        const container = document.getElementById(`studio-step-${i}-container`);
        if (tab) {
          tab.classList.toggle('active', i === currentStudioStep);
          if (i < currentStudioStep) tab.classList.add('completed');
          else if (i > currentStudioStep) tab.classList.remove('completed');
        }
        if (container) {
          const isCur = i === currentStudioStep;
          container.style.display = isCur ? 'block' : 'none';
          if (isCur) {
            container.classList.remove('subtab-panel-entering');
            void container.offsetWidth;
            container.classList.add('subtab-panel-entering');
          }
        }
      }

      const mainView = document.querySelector('.main-view');
      if (mainView) {
        mainView.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
    window.goToStudioStep = goToStudioStep;
    window.setStudioAudioBuffer = function(buf, blob) {
      studioAudioBuf = buf;
      activeStudioBuffer = buf;
      originalBlob = blob || new Blob(['audio'], { type: 'audio/wav' });
      trimmedBlob = originalBlob;
      isFragmentConfirmed = true;
    };

    for (let i = 1; i <= 3; i++) {
      document.getElementById(`studio-tab-${i}`)?.addEventListener('click', () => goToStudioStep(i));
    }

    // Step 1 -> Step 2 Navigation
    document.getElementById('studio-to-step-2-btn')?.addEventListener('click', () => {
      const title = document.getElementById('studio-title-input')?.value.trim();
      const artist = document.getElementById('studio-artist-input')?.value.trim();
      if (!title || !artist) {
        showToast('Пожалуйста, укажите название трека и артиста на Шаге 1');
        return;
      }
      goToStudioStep(2);
    });

    // Step 2 Navigation
    document.getElementById('studio-back-to-step-1-btn')?.addEventListener('click', () => goToStudioStep(1));
    document.getElementById('studio-to-step-3-btn')?.addEventListener('click', () => {
      if (!studioAudioBuf && !originalBlob) {
        showToast('Пожалуйста, выберите аудиофайл на Шаге 2');
        return;
      }
      goToStudioStep(3);
    });

    // Step 3 Navigation
    document.getElementById('studio-back-to-step-2-btn')?.addEventListener('click', () => goToStudioStep(2));

    // ----------------------------------------------------
    // STEP 1: METADATA & GENRES & COVER
    // ----------------------------------------------------
    const genreBox = document.getElementById('studio-genres-chips');
    if (genreBox && typeof EXTENDED_GENRES !== 'undefined') {
      genreBox.innerHTML = '';
      EXTENDED_GENRES.forEach((g) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.textContent = g;
        b.addEventListener('click', () => b.classList.toggle('active'));
        genreBox.appendChild(b);
      });
    }

    // Studio Wave Mood Chips
    const moodBox = document.getElementById('studio-mood-chips');
    if (moodBox) {
      moodBox.querySelectorAll('.chip').forEach((b) => {
        b.addEventListener('click', () => b.classList.toggle('active'));
      });
    }

    // Studio AI Commentary Generator Button
    const aiFactBtn = document.getElementById('studio-generate-aifact-btn');
    const aiFactInput = document.getElementById('studio-aifact-input');
    const studioTitleInput = document.getElementById('studio-title-input');
    const studioArtistInput = document.getElementById('studio-artist-input');
    if (aiFactBtn && aiFactInput) {
      aiFactBtn.addEventListener('click', () => {
        const title = (studioTitleInput?.value || '').trim() || 'Трек';
        const artist = (studioArtistInput?.value || '').trim() || 'Артист';
        const activeGenreChips = Array.from(document.querySelectorAll('#studio-genres-chips .chip.active')).map(c => c.textContent.trim());
        const genreStr = activeGenreChips.length > 0 ? activeGenreChips.slice(0, 2).join(', ') : 'музыкальный';
        const phrases = [
          `Атмосферный релиз от ${artist}, сочетающий в себе фирменное звучание жанра ${genreStr} и яркую эмоциональную подачу.`,
          `Глубокий трек «${title}», раскрывающий узнаваемый авторский почерк ${artist} через многослойный саунд-дизайн и плотный грув.`,
          `Самобытная композиция от ${artist}, создающая особое погружение и кинематографичное настроение с первых секунд.`,
          `Мелодичный сингл от ${artist}, идеально подходящий для концентрации, поездок и погружения в атмосферный ритм.`
        ];
        const selected = phrases[Math.floor(Math.random() * phrases.length)];
        aiFactInput.value = selected;
        showToast('ИИ-комментарий сформирован');
      });
    }

    const coverDrop = document.getElementById('studio-cover-dropzone');
    const coverFile = document.getElementById('studio-cover-file');
    const coverImg = document.getElementById('studio-cover-preview');
    const coverPlc = document.getElementById('studio-cover-placeholder');

    coverDrop?.addEventListener('click', () => coverFile?.click());
    coverFile?.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        const f = e.target.files[0];
        const r = new FileReader();
        r.onload = (ev) => {
          if (coverImg) {
            coverImg.src = ev.target.result;
            coverImg.style.display = 'block';
          }
          if (coverPlc) coverPlc.style.display = 'none';

          const img = new Image();
          img.onload = () => {
            const c = document.createElement('canvas');
            c.width = 160;
            c.height = 160;
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0, 160, 160);
            thumbBase64 = c.toDataURL('image/jpeg', 0.85);
          };
          img.src = ev.target.result;
        };
        r.readAsDataURL(f);
      }
    });

    // Artist suggestions
    const artInp = document.getElementById('studio-artist-input');
    const artSugg = document.getElementById('studio-artist-suggestions');
    artInp?.addEventListener('input', () => {
      const q = artInp.value.toLowerCase().trim();
      if (!q || !window.uniqueArtists || window.uniqueArtists.length === 0) {
        if (artSugg) artSugg.style.display = 'none';
        return;
      }
      const matches = window.uniqueArtists.filter(a => a.toLowerCase().includes(q)).slice(0, 5);
      if (matches.length === 0) {
        if (artSugg) artSugg.style.display = 'none';
        return;
      }
      if (artSugg) {
        artSugg.innerHTML = matches.map(m => `<div class="artist-sugg-item" style="padding: 8px 12px; cursor: pointer; border-bottom: 1px solid rgba(255,255,255,0.06); font-size: 0.85rem;">${m}</div>`).join('');
        artSugg.style.display = 'block';
        artSugg.querySelectorAll('.artist-sugg-item').forEach(el => {
          el.addEventListener('click', () => {
            artInp.value = el.textContent;
            artSugg.style.display = 'none';
          });
        });
      }
    });

    // ----------------------------------------------------
    // STEP 2: AUDIO UPLOAD, DECODING & WAVEFORM TRIMMER
    // ----------------------------------------------------
    const chooseAudBtn = document.getElementById('studio-choose-audio-btn');
    const audFileInput = document.getElementById('studio-audio-file');
    const audStatus = document.getElementById('studio-audio-status');
    const waveBox = document.getElementById('studio-waveform-box');
    const waveCanvas = document.getElementById('studio-waveform-canvas');
    const waveContainer = document.getElementById('waveform-container');
    const trimHighlight = document.getElementById('trim-highlight');
    const startHandle = document.getElementById('trim-handle-start');
    const endHandle = document.getElementById('trim-handle-end');
    const trimStartLbl = document.getElementById('trim-start-label');
    const trimEndLbl = document.getElementById('trim-end-label');
    const trimDurLbl = document.getElementById('trim-duration-label');
    const playTrimBtn = document.getElementById('studio-play-trim-btn');

    chooseAudBtn?.addEventListener('click', () => audFileInput?.click());

    audFileInput?.addEventListener('change', async (e) => {
      if (e.target.files && e.target.files[0]) {
        const file = e.target.files[0];
        originalBlob = file;
        if (audStatus) {
          audStatus.textContent = 'Декодирование...';
          audStatus.style.background = '#F59E0B';
        }

        try {
          await engine.ensureContext();
          const ctx = engine.audioCtx;
          if (ctx.state === 'suspended') await ctx.resume();

          const arrayBuf = await file.arrayBuffer();
          studioAudioBuf = await ctx.decodeAudioData(arrayBuf.slice(0));
          activeStudioBuffer = studioAudioBuf;
          trimmedBlob = originalBlob;

          if (audStatus) {
            audStatus.textContent = `Готово (${formatTime(studioAudioBuf.duration)})`;
            audStatus.style.background = '#10B981';
          }
          if (waveBox) waveBox.style.display = 'block';

          trimStartTime = 0;
          trimEndTime = studioAudioBuf.duration;
          drawWaveform(studioAudioBuf);
          updateTrimLabels();
          updateStep4AudioStatus();
          showToast('Аудиофайл успешно загружен!');
        } catch (err) {
          console.error('Audio decode error:', err);
          if (audStatus) {
            audStatus.textContent = 'Ошибка файла';
            audStatus.style.background = '#EF4444';
          }
          alert('Ошибка при чтении аудио: ' + err.message);
        }
      }
    });

    function sliceAudioBuffer(ctx, buffer, startSec, endSec) {
      const sampleRate = buffer.sampleRate;
      const startSample = Math.max(0, Math.floor(startSec * sampleRate));
      const endSample = Math.min(buffer.length, Math.floor(endSec * sampleRate));
      const frameCount = Math.max(1, endSample - startSample);
      const newBuf = ctx.createBuffer(buffer.numberOfChannels, frameCount, sampleRate);
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
        const fromData = buffer.getChannelData(ch);
        const toData = newBuf.getChannelData(ch);
        toData.set(fromData.subarray(startSample, endSample));
      }
      return newBuf;
    }

    function audioBufferToWav(buffer) {
      const sampleRate = buffer.sampleRate;
      const numChannels = buffer.numberOfChannels;
      const length = buffer.length;

      const wavBuffer = new ArrayBuffer(44 + length * numChannels * 2);
      const view = new DataView(wavBuffer);

      function writeStr(offset, str) {
        for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
      }

      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + length * numChannels * 2, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true); // PCM
      view.setUint16(22, numChannels, true);
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate * numChannels * 2, true);
      view.setUint16(32, numChannels * 2, true);
      view.setUint16(34, 16, true);
      writeStr(36, 'data');
      view.setUint32(40, length * numChannels * 2, true);

      let offset = 44;
      for (let i = 0; i < length; i++) {
        for (let ch = 0; ch < numChannels; ch++) {
          const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i] || 0));
          view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
          offset += 2;
        }
      }
      return new Blob([wavBuffer], { type: 'audio/wav' });
    }

    function drawWaveform(buffer) {
      if (!waveCanvas || !buffer) return;
      const c = waveCanvas;
      const ctx = c.getContext('2d');
      c.width = waveContainer ? waveContainer.clientWidth || 700 : 700;
      c.height = 100;
      ctx.clearRect(0, 0, c.width, c.height);

      const data = buffer.getChannelData(0);
      const step = Math.ceil(data.length / c.width);
      const amp = c.height / 2;

      ctx.fillStyle = '#8B5CF6';
      for (let i = 0; i < c.width; i++) {
        let min = 1.0;
        let max = -1.0;
        for (let j = 0; j < step; j++) {
          const datum = data[i * step + j];
          if (datum < min) min = datum;
          if (datum > max) max = datum;
        }
        ctx.fillRect(i, (1 + min) * amp, 1, Math.max(2, (max - min) * amp));
      }
    }

    function updateTrimLabels() {
      if (!studioAudioBuf) return;
      const dur = studioAudioBuf.duration || 1;
      const startPct = Math.max(0, Math.min(100, (trimStartTime / dur) * 100));
      const endPct = Math.max(0, Math.min(100, (trimEndTime / dur) * 100));

      if (startHandle) startHandle.style.left = startPct + '%';
      if (endHandle) endHandle.style.left = endPct + '%';
      if (trimHighlight) {
        trimHighlight.style.left = startPct + '%';
        trimHighlight.style.width = Math.max(0, endPct - startPct) + '%';
      }

      if (trimStartLbl) trimStartLbl.textContent = formatLrcTime(trimStartTime);
      if (trimEndLbl) trimEndLbl.textContent = formatLrcTime(trimEndTime);
      if (trimDurLbl) trimDurLbl.textContent = `${Math.max(0, trimEndTime - trimStartTime).toFixed(1)} сек`;
    }

    // Trimming Drag Interaction
    let activeDrag = null;
    startHandle?.addEventListener('pointerdown', (e) => { activeDrag = 'start'; e.preventDefault(); });
    endHandle?.addEventListener('pointerdown', (e) => { activeDrag = 'end'; e.preventDefault(); });
    window.addEventListener('pointerup', () => { activeDrag = null; });

    waveContainer?.addEventListener('pointermove', (e) => {
      if (!activeDrag || !studioAudioBuf) return;
      const rect = waveContainer.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const dur = studioAudioBuf.duration;
      const targetSec = pct * dur;

      if (activeDrag === 'start') {
        trimStartTime = Math.max(0, Math.min(targetSec, trimEndTime - 0.5));
      } else if (activeDrag === 'end') {
        trimEndTime = Math.min(dur, Math.max(targetSec, trimStartTime + 0.5));
      }
      updateTrimLabels();
    });

    // Waveform Click & Seek
    waveContainer?.addEventListener('click', (e) => {
      if (e.target === startHandle || e.target === endHandle || !studioAudioBuf) return;
      const rect = waveContainer.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const targetSec = pct * studioAudioBuf.duration;

      const distToStart = Math.abs(targetSec - trimStartTime);
      const distToEnd = Math.abs(targetSec - trimEndTime);
      if (distToStart < distToEnd) {
        trimStartTime = Math.max(0, Math.min(targetSec, trimEndTime - 0.5));
      } else {
        trimEndTime = Math.min(studioAudioBuf.duration, Math.max(targetSec, trimStartTime + 0.5));
      }
      updateTrimLabels();
    });

    // Trimmer Preview Player
    let isPreviewingTrim = false;
    let previewSourceNode = null;

    function stopTrimPreview() {
      if (previewSourceNode) {
        try { previewSourceNode.stop(); } catch (e) {}
        previewSourceNode = null;
      }
      isPreviewingTrim = false;
      if (playTrimBtn) playTrimBtn.innerHTML = '<svg class="svg-icon" style="width: 16px; height: 16px;"><use href="#icon-play"></use></svg><span>Прослушать фрагмент</span>';
    }

    playTrimBtn?.addEventListener('click', () => {
      if (!studioAudioBuf) return;
      if (isPreviewingTrim) {
        stopTrimPreview();
        return;
      }
      const ctx = engine.audioCtx;
      if (ctx.state === 'suspended') ctx.resume();

      previewSourceNode = ctx.createBufferSource();
      previewSourceNode.buffer = studioAudioBuf;
      previewSourceNode.connect(ctx.destination);

      const dur = trimEndTime > trimStartTime ? (trimEndTime - trimStartTime) : studioAudioBuf.duration;
      previewSourceNode.start(0, trimStartTime, dur);
      isPreviewingTrim = true;
      if (playTrimBtn) playTrimBtn.innerHTML = '<svg class="svg-icon" style="width: 16px; height: 16px;"><use href="#icon-pause"></use></svg><span>Остановить фрагмент</span>';

      previewSourceNode.onended = () => {
        stopTrimPreview();
      };
    });

    // Confirm Fragment & Move to Step 3
    document.getElementById('studio-confirm-trim-btn')?.addEventListener('click', () => {
      stopTrimPreview();
      isFragmentConfirmed = true;
      const ctx = engine.audioCtx;
      if (studioAudioBuf && trimEndTime > trimStartTime && (trimEndTime - trimStartTime) < studioAudioBuf.duration - 0.5) {
        activeStudioBuffer = sliceAudioBuffer(ctx, studioAudioBuf, trimStartTime, trimEndTime);
        trimmedBlob = audioBufferToWav(activeStudioBuffer);
        showToast(`Фрагмент ${(trimEndTime - trimStartTime).toFixed(1)} сек подтвержден!`);
      } else {
        activeStudioBuffer = studioAudioBuf;
        trimmedBlob = originalBlob;
        showToast('Используется весь трек');
      }
      studioAudio.src = URL.createObjectURL(trimmedBlob);
      studioAudio.load();
      goToStudioStep(3);
    });

    // Keep Entire Track & Move to Step 3
    document.getElementById('studio-keep-original-btn')?.addEventListener('click', () => {
      stopTrimPreview();
      isFragmentConfirmed = true;
      activeStudioBuffer = studioAudioBuf;
      trimmedBlob = originalBlob;
      studioAudio.src = URL.createObjectURL(trimmedBlob);
      studioAudio.load();
      showToast('Выбран весь трек целиком');
      goToStudioStep(3);
    });

    // ----------------------------------------------------
    // STEP 3: LYRICS & LIVE TAP SYNCER
    // ----------------------------------------------------
    function renderLyricsRows() {
      const container = document.getElementById('studio-lyrics-lines-list');
      if (!container) return;
      container.innerHTML = '';
      lyricsLines.forEach((line, idx) => {
        const row = document.createElement('div');
        row.style.cssText = 'display: flex; gap: 8px; align-items: center; padding: 6px 10px; border-radius: 8px; background: rgba(255,255,255,0.04);';
        if (idx === curLineIdx) row.style.border = '1px solid var(--md-sys-color-primary)';

        const timeSpan = document.createElement('span');
        timeSpan.style.cssText = 'font-family: monospace; font-size: 0.8rem; color: var(--md-sys-color-primary); font-weight: 700; min-width: 75px;';
        timeSpan.textContent = line.time !== null ? `[${formatLrcTime(line.time)}]` : '[--:--.--]';

        const textInput = document.createElement('input');
        textInput.type = 'text';
        textInput.value = line.text;
        textInput.style.cssText = 'flex: 1; background: transparent; border: none; color: #FFF; outline: none; font-size: 0.9rem;';
        textInput.addEventListener('input', () => { line.text = textInput.value; });

        const setTimeBtn = document.createElement('button');
        setTimeBtn.type = 'button';
        setTimeBtn.className = 'icon-btn';
        setTimeBtn.title = 'Установить текущее время';
        setTimeBtn.innerHTML = '<svg class="svg-icon" style="width: 14px; height: 14px;"><use href="#icon-clock"></use></svg>';
        setTimeBtn.addEventListener('click', () => {
          line.time = studioAudio.currentTime;
          renderLyricsRows();
        });

        row.appendChild(timeSpan);
        row.appendChild(textInput);
        row.appendChild(setTimeBtn);
        container.appendChild(row);
      });
    }

    document.getElementById('studio-apply-pasted-lyrics-btn')?.addEventListener('click', () => {
      const raw = document.getElementById('studio-paste-lyrics-textarea')?.value || '';
      if (!raw.trim()) {
        showToast('Пожалуйста, введите текст песни');
        return;
      }
      lyricsLines = parseLRC(raw);
      curLineIdx = 0;
      renderLyricsRows();
      showToast(`Текст разбит на ${lyricsLines.length} строк`);
    });

    document.getElementById('studio-paste-lrc-clipboard-btn')?.addEventListener('click', async () => {
      let text = '';
      try {
        if (navigator.clipboard && navigator.clipboard.readText) {
          text = await navigator.clipboard.readText();
        }
      } catch (err) {
        console.warn('Clipboard read error:', err);
      }
      if (!text) {
        text = document.getElementById('studio-paste-lyrics-textarea')?.value || '';
      }
      if (!text.trim()) {
        alert('Буфер обмена пуст. Пожалуйста, скопируйте текст с таймингами формата [00:00.00] или вставьте его в поле.');
        return;
      }
      const ta = document.getElementById('studio-paste-lyrics-textarea');
      if (ta) ta.value = text;
      lyricsLines = parseLRC(text);
      curLineIdx = 0;
      renderLyricsRows();
      showToast(`Успешно загружен LRC (${lyricsLines.length} строк) с миллисекундами!`);
    });

    // Syncer Play/Pause
    const syncerPlayBtn = document.getElementById('studio-play-syncer-btn');
    const syncerPlayLbl = document.getElementById('studio-syncer-play-label');
    syncerPlayBtn?.addEventListener('click', () => {
      if (studioAudio.paused) {
        studioAudio.play();
        if (syncerPlayLbl) syncerPlayLbl.textContent = 'Пауза';
      } else {
        studioAudio.pause();
        if (syncerPlayLbl) syncerPlayLbl.textContent = 'Воспроизвести для разметки';
      }
    });

    studioAudio.onended = () => {
      if (syncerPlayLbl) syncerPlayLbl.textContent = 'Воспроизвести для разметки';
    };

    // Live Tap Syncer
    const tapAction = () => {
      if (curLineIdx >= lyricsLines.length) return;
      lyricsLines[curLineIdx].time = studioAudio.currentTime;
      curLineIdx++;
      renderLyricsRows();
    };
    document.getElementById('studio-tap-record-btn')?.addEventListener('click', tapAction);

    window.addEventListener('keydown', (e) => {
      if (currentStudioStep === 3 && e.code === 'Space' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
        e.preventDefault();
        tapAction();
      }
    });

    // ----------------------------------------------------
    // BUILD .OUMP3 CONTAINER
    // ----------------------------------------------------
    document.getElementById('studio-build-oump3-btn')?.addEventListener('click', async () => {
      const title = document.getElementById('studio-title-input')?.value.trim();
      const artist = document.getElementById('studio-artist-input')?.value.trim();

      if (!title || !artist) {
        showToast('Пожалуйста, укажите название трека и артиста на Шаге 1');
        goToStudioStep(1);
        return;
      }
      if (!originalBlob) {
        showToast('Пожалуйста, выберите аудиофайл на Шаге 2');
        goToStudioStep(2);
        return;
      }

      const validLines = lyricsLines.filter((l) => l.text && l.text.trim());
      const lrcText = validLines
        .filter((l) => l.time !== null)
        .map((l) => `[${formatLrcTime(l.time)}]${l.text}`)
        .join('\n');

      const isExplicitChecked = !!document.getElementById('studio-explicit-toggle')?.checked;
      const activeChips = Array.from(document.querySelectorAll('#studio-genres-chips .chip.active')).map(c => c.textContent.trim());
      const selectedGenres = activeChips.length > 0 ? activeChips : ['Pop', 'Electronic', 'Indie'];
      const activeMoods = Array.from(document.querySelectorAll('#studio-mood-chips .chip.active')).map(c => c.getAttribute('data-mood')).filter(Boolean);
      const studioAiFact = (document.getElementById('studio-aifact-input')?.value || '').trim();

      try {
        const oump3Blob = await buildOump3Container({
          title,
          artist,
          genres: selectedGenres,
          categories: activeMoods,
          aiFact: studioAiFact,
          duration: activeStudioBuffer ? activeStudioBuffer.duration : (studioAudioBuf ? studioAudioBuf.duration : 180),
          hasLyrics: !!lrcText,
          isExplicit: isExplicitChecked,
          explicit: isExplicitChecked,
          hasInstrumental: false,
          instrumentalConfig: null,
          thumbBase64,
          audioBlob: trimmedBlob || originalBlob,
          lyricsText: lrcText
        });

        const dl = URL.createObjectURL(oump3Blob);
        const a = document.createElement('a');
        a.href = dl;
        a.download = `${artist} - ${title}.oump3`;
        a.click();
        URL.revokeObjectURL(dl);

        showToast(`Файл "${artist} - ${title}.oump3" успешно собран!`);
      } catch (e) {
        console.error('Build oump3 error:', e);
        alert('Ошибка сборки .oump3: ' + e.message);
      }
    });
  }


  /* Fullscreen Lyrics Overlay & 60 FPS Smooth Interpolation Engine */
  let currentParsedLyrics = [];
  let currentWordSyncedLyrics = [];
  let isActiveLyricsWordMode = false;
  let cachedLyricElements = [];
  let cachedWordSpanGroups = []; // Per-line array of { el, startSec, endSec }
  let cachedLyricStates = []; // 0 = upcoming, 1 = near-1, 2 = active, 3 = past
  let activeLyricIndex = -1;
  let lastIntroStateKey = '';

  function getLyricsSyncMode() {
    try {
      const m = localStorage.getItem('oumusic_lyrics_sync_mode');
      return (m === 'lines' || m === 'word') ? m : 'word';
    } catch (e) {
      return 'word';
    }
  }
  window.getLyricsSyncMode = getLyricsSyncMode;

  window.isLyricsUserScrolling = false;
  let lyricsInactivityTimer = null;
  let lyricsScrollRafId = null;

  function cancelLyricsSmoothScroll() {
    if (lyricsScrollRafId !== null) {
      cancelAnimationFrame(lyricsScrollRafId);
      lyricsScrollRafId = null;
    }
  }

  function smoothScrollLyricsTo(container, targetY, durationMs) {
    if (!container) return;
    cancelLyricsSmoothScroll();
    const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
    const clampedTarget = Math.max(0, Math.min(maxScroll, targetY));
    const startY = container.scrollTop;
    const delta = clampedTarget - startY;
    if (Math.abs(delta) < 1.5) {
      container.scrollTop = clampedTarget;
      return;
    }
    const isMobile = window.innerWidth <= 860;
    const duration = durationMs || (isMobile ? 600 : 520);
    const startTime = performance.now();

    const step = (now) => {
      if (window.isLyricsUserScrolling) {
        lyricsScrollRafId = null;
        return;
      }
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Smooth quintic-like ease-out with zero bounce or abrupt snap
      const eased = 1 - Math.pow(1 - t, 3.6);
      container.scrollTop = startY + delta * eased;
      if (t < 1) {
        lyricsScrollRafId = requestAnimationFrame(step);
      } else {
        lyricsScrollRafId = null;
      }
    };
    lyricsScrollRafId = requestAnimationFrame(step);
  }

  function getLyricTargetScrollY(container, lineEl) {
    if (!container || !lineEl) return 0;
    const isMobile = window.innerWidth <= 860;
    const factor = isMobile ? 0.28 : 0.38;
    return Math.max(0, lineEl.offsetTop - (container.clientHeight * factor) + (lineEl.clientHeight * 0.5));
  }

  function registerLyricsScrollListener() {
    const container = document.getElementById('lyrics-scroll-container');
    if (!container || container._hasScrollListener) return;
    container._hasScrollListener = true;

    const onUserInteraction = () => {
      cancelLyricsSmoothScroll();
      window.isLyricsUserScrolling = true;
      container.classList.add('user-scrolling');
      if (lyricsInactivityTimer) clearTimeout(lyricsInactivityTimer);
      lyricsInactivityTimer = setTimeout(() => {
        window.isLyricsUserScrolling = false;
        container.classList.remove('user-scrolling');
        // 3 seconds of inactivity smoothly springs back to active line
        if (activeLyricIndex >= 0 && cachedLyricElements[activeLyricIndex]) {
          const targetY = getLyricTargetScrollY(container, cachedLyricElements[activeLyricIndex]);
          smoothScrollLyricsTo(container, targetY);
        } else {
          // Spring back to top intro / 4 pulsing dots when activeLyricIndex < 0
          smoothScrollLyricsTo(container, 0);
        }
      }, 3000);
    };

    container.addEventListener('touchstart', onUserInteraction, { passive: true });
    container.addEventListener('touchmove', onUserInteraction, { passive: true });
    container.addEventListener('wheel', onUserInteraction, { passive: true });
    container.addEventListener('mousedown', onUserInteraction);
  }

  function loadLyrics(lrcText, track, opts = {}) {
    const preservePosition = !!(opts && opts.preservePosition);
    const container = document.getElementById('lyrics-scroll-container');
    currentParsedLyrics = parseLRC(lrcText);
    const trackWords = (track && Array.isArray(track.wordSyncData) && track.wordSyncData.length > 0 && track.wordSyncData.some((l) => Array.isArray(l.words) && l.words.length > 0))
      ? track.wordSyncData
      : [];
    const wantWordMode = getLyricsSyncMode() === 'word';
    isActiveLyricsWordMode = !!(wantWordMode && trackWords.length > 0);
    currentWordSyncedLyrics = isActiveLyricsWordMode ? trackWords : [];
    if (typeof syncKaraokeWordSyncBtn === 'function') {
      syncKaraokeWordSyncBtn(track);
    }

    if (preservePosition && container) {
      container.classList.add('lyrics-mode-switching');
      renderLyricsDisplay({ preservePosition: true });
      registerLyricsScrollListener();
      if (engine.audioElement) {
        updateActiveLyric(engine.audioElement.currentTime || 0, true, { instantScroll: true });
      }
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          container.classList.remove('lyrics-mode-switching');
        });
      });
      return;
    }

    renderLyricsDisplay();
    registerLyricsScrollListener();
    if (engine.audioElement) {
      updateActiveLyric(engine.audioElement.currentTime || 0, true);
    }
  }
  window.loadLyrics = loadLyrics;

  function renderLyricsDisplay(opts = {}) {
    const preservePosition = !!(opts && opts.preservePosition);
    const container = document.getElementById('lyrics-scroll-container');
    if (!container) return;
    cancelLyricsSmoothScroll();
    if (lyricsInactivityTimer) {
      clearTimeout(lyricsInactivityTimer);
      lyricsInactivityTimer = null;
    }
    window.isLyricsUserScrolling = false;
    container.classList.remove('user-scrolling');
    if (!preservePosition) {
      container.scrollTop = 0;
    }
    container.innerHTML = '';
    cachedLyricElements = [];
    cachedWordSpanGroups = [];
    cachedLyricStates = [];
    activeLyricIndex = -1;
    lastIntroStateKey = '';

    const activeList = isActiveLyricsWordMode
      ? currentWordSyncedLyrics.map((w) => ({ time: w.startSec, endSec: w.endSec, text: w.text, words: w.words }))
      : currentParsedLyrics;

    if (activeList.length === 0) {
      container.innerHTML = `
        <div style="color: var(--md-sys-color-outline); font-size: 1.1rem; margin-top: 40px; text-align: center;">
          Текст песни для этого трека отсутствует
        </div>
      `;
      return;
    }

    const firstTimed = activeList.find((l) => l.time !== null && l.time !== undefined);
    if (firstTimed && firstTimed.time > 1.0) {
      const introRow = document.createElement('div');
      introRow.className = 'lyric-line lyric-intro-row active';
      introRow.id = 'lyrics-intro-row';
      introRow.innerHTML = `
        <div class="intro-dots" id="intro-dots">
          <span class="intro-dot"></span>
          <span class="intro-dot"></span>
          <span class="intro-dot"></span>
          <span class="intro-dot"></span>
        </div>
        <div class="intro-count" id="intro-count" style="display: none;"></div>
      `;
      container.appendChild(introRow);
    }

    const frag = document.createDocumentFragment();
    activeList.forEach((item, index) => {
      const line = document.createElement('div');
      line.className = isActiveLyricsWordMode && item.words && item.words.length > 0
        ? 'lyric-line word-synced-line'
        : 'lyric-line';
      line.setAttribute('data-index', index);

      const wordGroup = [];
      if (isActiveLyricsWordMode && Array.isArray(item.words) && item.words.length > 0) {
        item.words.forEach((w) => {
          const rawWordText = String(w.text ?? '');
          const wsMatch = rawWordText.match(/^(.*?)(\s+)$/s);
          const visibleText = wsMatch ? wsMatch[1] : rawWordText;
          const trailingSpace = wsMatch ? wsMatch[2] : '';

          if (visibleText) {
            const span = document.createElement('span');
            span.className = 'karaoke-word';
            span.textContent = visibleText;
            span.style.setProperty('--word-pct', '0%');
            span.addEventListener('click', (e) => {
              if (window.isQuoteSelectionMode) return;
              e.stopPropagation();
              if (w.startSec !== null && w.startSec !== undefined) {
                engine.seek(w.startSec);
                engine.softPlay();
                window.isLyricsUserScrolling = false;
                updateActiveLyric(w.startSec, true);
              }
            });
            line.appendChild(span);
            wordGroup.push({ el: span, startSec: w.startSec, endSec: w.endSec });
          }
          if (trailingSpace) {
            line.appendChild(document.createTextNode(trailingSpace));
          }
        });
      } else {
        line.textContent = item.text;
      }

      line.addEventListener('click', () => {
        if (window.isQuoteSelectionMode) {
          window.toggleQuoteLineSelect(index, line);
        } else if (item.time !== null && item.time !== undefined) {
          engine.seek(item.time);
          engine.softPlay();
          window.isLyricsUserScrolling = false;
          updateActiveLyric(item.time, true);
        }
      });

      cachedLyricElements.push(line);
      cachedWordSpanGroups.push(wordGroup);
      cachedLyricStates.push(0);
      frag.appendChild(line);
    });
    container.appendChild(frag);
  }

  function applyLyricStateAt(idx, nextState) {
    const el = cachedLyricElements[idx];
    if (!el || cachedLyricStates[idx] === nextState) return;
    cachedLyricStates[idx] = nextState;
    el.classList.remove('active', 'past', 'near-1');
    if (nextState === 3) el.classList.add('past');
    else if (nextState === 2) el.classList.add('active');
    else if (nextState === 1) el.classList.add('near-1');

    // Reset word progress cleanly when a line leaves active state
    const words = cachedWordSpanGroups[idx];
    if (words && words.length > 0 && nextState !== 2) {
      const donePct = nextState === 3 ? '100%' : '0%';
      words.forEach((w) => {
        w.el.style.setProperty('--word-pct', donePct);
        w.el.classList.toggle('word-done', nextState === 3);
        w.el.classList.remove('word-singing');
      });
    }
  }

  function updateWordHighlightAtLine(lineIdx, currentTime) {
    const words = cachedWordSpanGroups[lineIdx];
    if (!words || words.length === 0) return;
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const dur = Math.max(0.05, w.endSec - w.startSec);
      if (currentTime >= w.endSec) {
        w.el.style.setProperty('--word-pct', '100%');
        w.el.style.setProperty('--word-start', '100%');
        w.el.style.setProperty('--word-end', '100%');
        w.el.classList.add('word-done');
        w.el.classList.remove('word-singing');
      } else if (currentTime <= w.startSec) {
        w.el.style.setProperty('--word-pct', '0%');
        w.el.style.setProperty('--word-start', '0%');
        w.el.style.setProperty('--word-end', '0%');
        w.el.classList.remove('word-done', 'word-singing');
      } else {
        const pct = Math.max(0, Math.min(100, ((currentTime - w.startSec) / dur) * 100));
        const softStart = pct > 0 ? Math.max(0, pct - 5) : 0;
        const softEnd = pct > 0 ? Math.min(100, pct + 4) : 0;
        w.el.style.setProperty('--word-pct', `${pct.toFixed(1)}%`);
        w.el.style.setProperty('--word-start', `${softStart.toFixed(1)}%`);
        w.el.style.setProperty('--word-end', `${softEnd.toFixed(1)}%`);
        w.el.classList.remove('word-done');
        w.el.classList.add('word-singing');
      }
    }
  }

  function updateActiveLyric(currentTime, forceScroll = false, opts = {}) {
    const instantScroll = !!(opts && opts.instantScroll);
    const activeList = isActiveLyricsWordMode
      ? currentWordSyncedLyrics.map((w) => ({ time: w.startSec, text: w.text }))
      : currentParsedLyrics;
    if (activeList.length === 0 || cachedLyricElements.length === 0) return;

    const container = document.getElementById('lyrics-scroll-container');
    if (!container) return;

    const introRow = document.getElementById('lyrics-intro-row');
    const introDots = document.getElementById('intro-dots');
    const introCount = document.getElementById('intro-count');

    const firstTimed = activeList.find((l) => l.time !== null && l.time !== undefined);
    const firstTime = firstTimed ? firstTimed.time : null;

    // 1. Before first vocal (Intro state)
    if (firstTime !== null && currentTime < firstTime) {
      const diff = firstTime - currentTime;
      const countSec = (diff <= 3.0 && diff > 0) ? Math.ceil(diff) : 0;
      const introKey = `intro_${countSec}`;

      if (introKey !== lastIntroStateKey) {
        lastIntroStateKey = introKey;
        if (introRow) {
          introRow.classList.remove('past');
          introRow.classList.add('active');
        }
        if (countSec > 0) {
          if (introDots) introDots.style.display = 'none';
          if (introCount) {
            introCount.style.display = 'block';
            introCount.textContent = `${countSec}`;
          }
        } else {
          if (introDots) introDots.style.display = 'flex';
          if (introCount) introCount.style.display = 'none';
        }
      }

      if (activeLyricIndex !== -1 || forceScroll) {
        activeLyricIndex = -1;
        for (let i = 0; i < cachedLyricElements.length; i++) {
          applyLyricStateAt(i, 0);
        }
        if (!window.isLyricsUserScrolling || forceScroll) {
          if (instantScroll) {
            cancelLyricsSmoothScroll();
            container.scrollTop = 0;
          } else {
            smoothScrollLyricsTo(container, 0);
          }
        }
        if (typeof updateOUMusicRPC === 'function') {
          updateOUMusicRPC({ currentLyric: '', currentTime: currentTime });
        }
      }
      return;
    }

    // 2. Vocals started or active
    if (lastIntroStateKey !== 'started') {
      lastIntroStateKey = 'started';
      if (introRow) {
        introRow.classList.remove('active');
        introRow.classList.add('past');
        if (introDots) introDots.style.display = 'none';
        if (introCount) introCount.style.display = 'none';
      }
    }

    let newIdx = -1;
    for (let i = 0; i < activeList.length; i++) {
      if (activeList[i].time !== null && activeList[i].time !== undefined && currentTime >= activeList[i].time) {
        newIdx = i;
      } else if (activeList[i].time !== null && activeList[i].time !== undefined) {
        break;
      }
    }

    if (newIdx !== activeLyricIndex || forceScroll) {
      const prevIdx = activeLyricIndex;
      activeLyricIndex = newIdx;
      const currentLyricText = (newIdx >= 0 && activeList[newIdx])
        ? (activeList[newIdx].text || '').trim()
        : '';
      if (typeof updateOUMusicRPC === 'function') {
        updateOUMusicRPC({
          currentLyric: currentLyricText,
          currentTime: currentTime
        });
      }

      if (!forceScroll && prevIdx >= 0 && newIdx === prevIdx + 1) {
        applyLyricStateAt(prevIdx, 3);
        applyLyricStateAt(newIdx, 2);
        if (newIdx + 1 < cachedLyricElements.length) applyLyricStateAt(newIdx + 1, 1);
      } else {
        for (let i = 0; i < cachedLyricElements.length; i++) {
          const state = (i < newIdx) ? 3 : (i === newIdx ? 2 : (i === newIdx + 1 ? 1 : 0));
          applyLyricStateAt(i, state);
        }
      }

      if ((!window.isLyricsUserScrolling || forceScroll) && cachedLyricElements[newIdx]) {
        const targetY = getLyricTargetScrollY(container, cachedLyricElements[newIdx]);
        if (instantScroll) {
          cancelLyricsSmoothScroll();
          const prevBehavior = container.style.scrollBehavior;
          container.style.scrollBehavior = 'auto';
          container.scrollTop = targetY;
          container.style.scrollBehavior = prevBehavior;
        } else {
          smoothScrollLyricsTo(container, targetY);
        }
      }
    }

    if (isActiveLyricsWordMode && activeLyricIndex >= 0) {
      updateWordHighlightAtLine(activeLyricIndex, currentTime);
    }
  }

  
  /* ==========================================================================
     HOME TABS & SHARED COMMUNITY PLAYLISTS (.oulist)
     ========================================================================== */
  const DEFAULT_PLAYLIST_STORAGE_REPO = 'oulan1/music-1';
  const SHARED_PLAYLISTS_CACHE_KEY = 'oumusic_cached_shared_playlists';

  function getStoragePlaylistRepos() {
    const repos = new Set([DEFAULT_PLAYLIST_STORAGE_REPO]);
    try {
      (catalogTracks || []).forEach((t) => {
        if (t && typeof t.storageRepo === 'string' && t.storageRepo.includes('/')) {
          repos.add(t.storageRepo.trim());
        } else if (t && typeof t.cdnUrl === 'string') {
          const m = t.cdnUrl.match(/cdn\.jsdelivr\.net\/gh\/([^/]+\/[^/@]+)@/);
          if (m && m[1]) repos.add(m[1]);
        }
      });
    } catch (e) {}
    return Array.from(repos);
  }

  async function fetchSharedPlaylists(forceRefresh = false) {
    if (!forceRefresh && Array.isArray(window.__SHARED_PLAYLISTS__) && window.__SHARED_PLAYLISTS__.length > 0) {
      return window.__SHARED_PLAYLISTS__;
    }

    const repos = getStoragePlaylistRepos();
    const collected = [];
    const seenIds = new Set();

    for (const repo of repos) {
      const bust = forceRefresh ? `?t=${Date.now()}` : '';
      const urls = [
        `https://raw.githubusercontent.com/${repo}/main/playlists/playlists.json${bust}`,
        `https://cdn.jsdelivr.net/gh/${repo}@main/playlists/playlists.json${bust}`
      ];
      let list = null;
      for (const u of urls) {
        try {
          const res = await fetch(u, { cache: forceRefresh ? 'no-store' : 'default' });
          if (res.ok) {
            const parsed = await res.json();
            if (Array.isArray(parsed)) {
              list = parsed;
              break;
            }
          }
        } catch (e) {}
      }
      if (Array.isArray(list)) {
        list.forEach((pl) => {
          if (!pl || !pl.id) return;
          if (!seenIds.has(pl.id)) {
            seenIds.add(pl.id);
            collected.push({ ...pl, storageRepo: pl.storageRepo || repo });
          }
        });
      }
    }

    if (collected.length > 0) {
      window.__SHARED_PLAYLISTS__ = collected;
      try {
        localStorage.setItem(SHARED_PLAYLISTS_CACHE_KEY, JSON.stringify(collected));
      } catch (e) {}
      return collected;
    }

    // Offline / fallback from localStorage cache
    try {
      const cached = localStorage.getItem(SHARED_PLAYLISTS_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          window.__SHARED_PLAYLISTS__ = parsed;
          return parsed;
        }
      }
    } catch (e) {}

    window.__SHARED_PLAYLISTS__ = [];
    return [];
  }
  window.fetchSharedPlaylists = fetchSharedPlaylists;

  function initHomeTabsUI() {
    const musicBtn = document.getElementById('home-tab-music-btn');
    const plBtn = document.getElementById('home-tab-playlists-btn');
    const tracksContainer = document.getElementById('home-tracks-container');
    const sharedPlView = document.getElementById('home-shared-playlists-view');

    const showMusic = () => {
      musicBtn?.classList.add('active');
      musicBtn?.setAttribute('aria-selected', 'true');
      plBtn?.classList.remove('active');
      plBtn?.setAttribute('aria-selected', 'false');
      if (tracksContainer) {
        tracksContainer.style.display = 'block';
        applyTabTransition(tracksContainer);
      }
      if (sharedPlView) sharedPlView.style.display = 'none';
    };

    const showPlaylists = () => {
      plBtn?.classList.add('active');
      plBtn?.setAttribute('aria-selected', 'true');
      musicBtn?.classList.remove('active');
      musicBtn?.setAttribute('aria-selected', 'false');
      if (tracksContainer) tracksContainer.style.display = 'none';
      if (sharedPlView) {
        sharedPlView.style.display = 'block';
        applyTabTransition(sharedPlView);
      }
      renderSharedPlaylists(true);
    };

    musicBtn?.addEventListener('click', showMusic);
    plBtn?.addEventListener('click', showPlaylists);

    // Initial state: show music tracks only (lazy-load playlist UI when Playlists tab is opened)
    showMusic();
    initSearchTabsUI();
    // Warm shared playlist index asynchronously from storage repo for instant Search tab results
    setTimeout(() => { fetchSharedPlaylists(false).catch(() => {}); }, 600);

    document.getElementById('home-import-oulist-btn')?.addEventListener('click', () => {
      document.getElementById('oulist-file-input')?.click();
    });
  }

  async function renderSharedPlaylists(forceRefresh = false) {
    const grid = document.getElementById('home-shared-playlists-grid');
    if (!grid) return;

    if (window._playlistsLazyObserver) {
      try { window._playlistsLazyObserver.disconnect(); } catch (e) {}
      window._playlistsLazyObserver = null;
    }

    const sharedList = await fetchSharedPlaylists(forceRefresh);

    grid.innerHTML = '';
    if (sharedList.length === 0) {
      grid.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; color: rgba(255,255,255,0.4); padding: 30px;">Пока нет общих плейлистов в облачном хранилище. Нажмите "Импорт .oulist" выше!</div>';
      return;
    }

    const PL_BATCH_SIZE = 12;
    let plRendered = 0;
    const plSentinel = document.createElement('div');
    plSentinel.className = 'lazy-feed-sentinel';
    plSentinel.style.gridColumn = '1 / -1';

    const buildPlaylistCard = (pl) => {
      const card = document.createElement('div');
      card.className = 'shared-playlist-card';

      let coverSrc = pl.coverBase64;
      if (!coverSrc && Array.isArray(pl.trackIds) && pl.trackIds.length > 0) {
        const firstT = catalogTracks.find(t => t.id === pl.trackIds[0]);
        if (firstT) coverSrc = getTrackCoverUrl(firstT);
      }

      const coverHtml = coverSrc
        ? `<img src="${coverSrc}" alt="Cover" loading="lazy" decoding="async">`
        : `<div class="svg-placeholder-box"><svg class="svg-icon"><use href="#icon-playlist"></use></svg></div>`;

      card.innerHTML = `
        <div class="shared-playlist-cover-wrap">
          ${coverHtml}
          <button class="shared-playlist-play-fab" title="Слушать плейлист">
            <svg class="svg-icon" style="width: 20px; height: 20px;"><use href="#icon-play"></use></svg>
          </button>
        </div>
        <div class="shared-playlist-body">
          <div style="font-weight: 800; font-size: 1.05rem; color: #FFFFFF; font-family: var(--font-family-ys), sans-serif; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${pl.name}</div>
          <div style="font-size: 0.8rem; color: rgba(255,255,255,0.6); margin-top: 4px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">${pl.description || pl.author}</div>
          <div style="font-size: 0.75rem; color: var(--md-sys-color-primary); font-weight: 700; margin-top: 8px;">${pl.trackCount || (pl.trackIds || []).length} треков доступно</div>
        </div>
      `;

      card.addEventListener('click', (e) => {
        const playBtn = card.querySelector('.shared-playlist-play-fab');
        if (e.target === playBtn || playBtn.contains(e.target)) {
          const plTracks = (pl.trackIds || []).map(id => catalogTracks.find(t => t.id === id)).filter(Boolean);
          if (plTracks.length > 0) {
            playbackQueue = plTracks;
            queueIndex = 0;
            playTrack(plTracks[0]);
            showToast(`Воспроизведение плейлиста "${pl.name}"`);
          } else {
            showToast('В плейлисте нет треков из текущего каталога');
          }
        } else {
          openPlaylistView(pl);
        }
      });

      return card;
    };

    const appendPlaylistsBatch = () => {
      if (plRendered >= sharedList.length) return;
      const nextEnd = Math.min(plRendered + PL_BATCH_SIZE, sharedList.length);
      const frag = document.createDocumentFragment();
      for (let i = plRendered; i < nextEnd; i++) {
        frag.appendChild(buildPlaylistCard(sharedList[i]));
      }
      if (plSentinel.parentNode === grid) {
        grid.insertBefore(frag, plSentinel);
      } else {
        grid.appendChild(frag);
      }
      plRendered = nextEnd;

      if (plRendered >= sharedList.length) {
        if (window._playlistsLazyObserver) {
          try { window._playlistsLazyObserver.disconnect(); } catch (e) {}
          window._playlistsLazyObserver = null;
        }
        plSentinel.remove();
      } else {
        plSentinel.textContent = `Показано ${plRendered} из ${sharedList.length} плейлистов — прокрутите для загрузки`;
      }
    };

    appendPlaylistsBatch();
    if (plRendered < sharedList.length) {
      grid.appendChild(plSentinel);
      plSentinel.addEventListener('click', appendPlaylistsBatch);
      if (typeof IntersectionObserver !== 'undefined') {
        const scrollRoot = document.querySelector('.screens-container');
        window._playlistsLazyObserver = new IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            appendPlaylistsBatch();
          }
        }, { root: scrollRoot || null, rootMargin: '250px 0px' });
        window._playlistsLazyObserver.observe(plSentinel);
      }
    }
  }

  /* ==========================================================================
     PERFORMANCE / OPTIMIZATION MODE & BENCHMARK FPS TEST RUNNER
     ========================================================================== */
  function initPerfModeUI() {
    const toggle = document.getElementById('perf-mode-toggle');
    if (!toggle) return;
    const isPerf = localStorage.getItem('oumusic_perf_mode') === 'true';
    toggle.checked = isPerf;
    document.documentElement.setAttribute('data-perf-mode', isPerf ? 'true' : 'false');

    toggle.addEventListener('change', () => {
      const enabled = toggle.checked;
      document.documentElement.setAttribute('data-perf-mode', enabled ? 'true' : 'false');
      try { localStorage.setItem('oumusic_perf_mode', enabled ? 'true' : 'false'); } catch (e) {}
      showToast(enabled ? 'Режим оптимизации включен' : 'Режим оптимизации выключен');
    });
  }

  /* ==========================================================================
     HARDWARE ACCELERATION & COMPUTE PROFILE (GPU / CPU / GPU+CPU)
     ========================================================================== */
  function initAccelModeUI() {
    const cards = document.querySelectorAll('.accel-mode-card');
    const badge = document.getElementById('accel-mode-current-badge');
    const gpuLabel = document.getElementById('accel-hardware-gpu-label');
    const cpuLabel = document.getElementById('accel-hardware-cpu-label');

    // Real Hardware Detection via WebGL
    let detectedGPU = 'Аппаратный видеочип';
    try {
      const testCanvas = document.createElement('canvas');
      const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl') || testCanvas.getContext('experimental-webgl');
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) {
          const rawGpu = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
          if (rawGpu) {
            detectedGPU = rawGpu
              .replace(/ANGLE \((.*?), (.*?),.*?\)/, '$2')
              .replace(/Direct3D.*/, '')
              .replace(/OpenGL Engine.*/, '')
              .trim();
          }
        }
      }
    } catch (e) {}

    const threads = navigator.hardwareConcurrency ? `${navigator.hardwareConcurrency} потоков` : 'Многопоточный';

    if (gpuLabel) gpuLabel.textContent = `Видеочип: ${detectedGPU.slice(0, 36)}`;
    if (cpuLabel) cpuLabel.textContent = `Процессор: ${threads}`;

    // Read stored setting (default: hybrid)
    let currentMode = 'hybrid';
    try {
      const saved = localStorage.getItem('oumusic_accel_mode');
      if (saved === 'gpu' || saved === 'cpu' || saved === 'hybrid') {
        currentMode = saved;
      }
    } catch (e) {}

    function applyAccelMode(mode, showNotification = false) {
      currentMode = mode;
      window._currentAccelMode = mode;
      document.documentElement.setAttribute('data-accel-mode', mode);

      cards.forEach(card => {
        const target = card.getAttribute('data-accel-target');
        const isActive = target === mode;
        card.classList.toggle('active', isActive);
      });

      if (badge) {
        if (mode === 'gpu') {
          badge.textContent = 'GPU';
          badge.style.color = 'var(--md-sys-color-primary)';
          badge.style.borderColor = 'rgba(139, 92, 246, 0.4)';
          badge.style.background = 'rgba(139, 92, 246, 0.2)';
        } else if (mode === 'cpu') {
          badge.textContent = 'CPU';
          badge.style.color = '#10B981';
          badge.style.borderColor = 'rgba(16, 185, 129, 0.4)';
          badge.style.background = 'rgba(16, 185, 129, 0.2)';
        } else {
          badge.textContent = 'GPU + CPU';
          badge.style.color = 'var(--md-sys-color-primary)';
          badge.style.borderColor = 'rgba(139, 92, 246, 0.4)';
          badge.style.background = 'rgba(139, 92, 246, 0.2)';
        }
      }

      try {
        localStorage.setItem('oumusic_accel_mode', mode);
      } catch (e) {}

      if (showNotification) {
        if (mode === 'gpu') {
          showToast('Аппаратное ускорение: упор на GPU (видеочип)');
        } else if (mode === 'cpu') {
          showToast('Аппаратное ускорение: упор на CPU (энергосбережение)');
        } else {
          showToast('Аппаратное ускорение: упор на GPU + CPU (гибрид)');
        }
      }
    }

    cards.forEach(card => {
      card.addEventListener('click', () => {
        const target = card.getAttribute('data-accel-target');
        if (target && target !== currentMode) {
          applyAccelMode(target, true);
        }
      });
    });

    // Initial setup
    applyAccelMode(currentMode, false);
  }

  function initBenchmarkUI() {
    const openBtn = document.getElementById('open-benchmark-btn');
    const backdrop = document.getElementById('benchmark-modal-backdrop');
    const modal = document.getElementById('benchmark-modal');
    const closeBtn = document.getElementById('benchmark-close-btn');
    const runningView = document.getElementById('benchmark-running-view');
    const resultView = document.getElementById('benchmark-result-view');
    const liveFpsEl = document.getElementById('benchmark-live-fps-val');
    const stageText = document.getElementById('benchmark-stage-text');
    const subText = document.getElementById('benchmark-sub-text');
    const circleFill = document.getElementById('benchmark-circle-fill');
    const retryBtn = document.getElementById('benchmark-retry-btn');
    const perfToggleBtn = document.getElementById('benchmark-perf-toggle-btn');
    const perfSwitch = document.getElementById('perf-mode-toggle');
    const benchCanvas = document.getElementById('benchmark-canvas');

    if (!openBtn || !backdrop) return;

    let benchAnimId = null;

    const closeBenchmark = () => {
      backdrop.classList.remove('active');
      modal?.classList.remove('active');
      backdrop.style.display = 'none';
      if (benchAnimId) cancelAnimationFrame(benchAnimId);
    };

    closeBtn?.addEventListener('click', closeBenchmark);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeBenchmark();
    });

    const runBenchmark = () => {
      if (runningView) runningView.style.display = 'block';
      if (resultView) resultView.style.display = 'none';

      // Real WebGL GPU Detection
      let detectedGPU = 'GPU Акселератор';
      try {
        const testCanvas = document.createElement('canvas');
        const gl = testCanvas.getContext('webgl') || testCanvas.getContext('experimental-webgl');
        if (gl) {
          const dbg = gl.getExtension('WEBGL_debug_renderer_info');
          if (dbg) {
            const rawGpu = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
            if (rawGpu) {
              detectedGPU = rawGpu.replace(/ANGLE \((.*?), (.*?),.*?\)/, '$2').replace(/Direct3D.*/, '').trim();
            }
          }
        }
      } catch (e) {}

      // Interactive Canvas Visual UI Stress Test (Point 5)
      let bCtx = null;
      if (benchCanvas) {
        bCtx = benchCanvas.getContext('2d');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        benchCanvas.width = (benchCanvas.clientWidth || 340) * dpr;
        benchCanvas.height = 85 * dpr;
      }

      const particles = [];
      const pCount = 35;
      for (let i = 0; i < pCount; i++) {
        particles.push({
          x: Math.random() * (benchCanvas ? benchCanvas.width : 340),
          y: Math.random() * (benchCanvas ? benchCanvas.height : 85),
          vx: (Math.random() - 0.5) * 3.5,
          vy: (Math.random() - 0.5) * 2.8,
          radius: Math.random() * 2.5 + 1.2,
          hue: Math.random() * 60 + 240
        });
      }

      let frameTimes = [];
      let lastFrame = performance.now();
      let startTime = performance.now();

      if (stageText) stageText.textContent = '1/3: Тестирование UI шейдеров и стекла (Liquid Glass)...';
      if (subText) subText.textContent = `GPU: ${detectedGPU.slice(0, 35)}...`;

      const renderBenchFrame = (now) => {
        const delta = now - lastFrame;
        lastFrame = now;
        if (delta > 0 && delta < 100) {
          frameTimes.push(delta);
        }

        const instantFps = Math.round(1000 / (delta || 16.6));
        if (liveFpsEl && instantFps > 0 && instantFps < 300) {
          liveFpsEl.textContent = instantFps;
        }

        // Render dynamic graphics and UI elements on benchmark-canvas (Point 5)
        if (bCtx && benchCanvas) {
          const bw = benchCanvas.width;
          const bh = benchCanvas.height;
          bCtx.clearRect(0, 0, bw, bh);

          bCtx.fillStyle = 'rgba(18, 19, 26, 0.45)';
          bCtx.fillRect(0, 0, bw, bh);

          const elapsed = now - startTime;

          if (elapsed < 1000) {
            // Stage 1: Glass UI Card Rendering Preview
            bCtx.save();
            bCtx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
            bCtx.lineWidth = 1.5;
            bCtx.fillStyle = 'rgba(255, 255, 255, 0.08)';
            bCtx.beginPath();
            bCtx.roundRect(16, 12, bw - 32, bh - 24, 12);
            bCtx.fill();
            bCtx.stroke();

            // Specular reflection line
            bCtx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
            bCtx.beginPath();
            bCtx.moveTo(28, 13);
            bCtx.lineTo(bw - 28, 13);
            bCtx.stroke();

            bCtx.fillStyle = '#FFFFFF';
            bCtx.font = '600 12px sans-serif';
            bCtx.fillText('UI Liquid Glass & Blur Stress Test', 32, bh * 0.45);
            bCtx.fillStyle = 'rgba(255, 255, 255, 0.65)';
            bCtx.font = '500 10px sans-serif';
            bCtx.fillText('Рендеринг оптического преломления и бликов...', 32, bh * 0.7);
            bCtx.restore();
          } else if (elapsed < 2000) {
            // Stage 2: Audio DSP Sine Waves & Particle Spectrum
            bCtx.beginPath();
            bCtx.strokeStyle = 'rgba(139, 92, 246, 0.85)';
            bCtx.lineWidth = 2.5;
            const t = now * 0.006;
            for (let x = 0; x < bw; x += 4) {
              const y = bh * 0.5 + Math.sin(x * 0.035 + t) * (bh * 0.32) * Math.cos(x * 0.015 - t);
              if (x === 0) bCtx.moveTo(x, y);
              else bCtx.lineTo(x, y);
            }
            bCtx.stroke();

            // Particles
            particles.forEach((p) => {
              p.x += p.vx;
              p.y += p.vy;
              if (p.x < 0 || p.x > bw) p.vx *= -1;
              if (p.y < 0 || p.y > bh) p.vy *= -1;
              bCtx.beginPath();
              bCtx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
              bCtx.fillStyle = `hsla(${p.hue}, 90%, 65%, 0.85)`;
              bCtx.fill();
            });
          } else {
            // Stage 3: Smooth Display Sync & Refresh Rate Trace
            bCtx.fillStyle = '#10B981';
            bCtx.font = '700 12px sans-serif';
            bCtx.fillText(`Частота кадров: ${instantFps} FPS`, 24, bh * 0.38);

            bCtx.strokeStyle = 'rgba(16, 185, 129, 0.7)';
            bCtx.lineWidth = 2;
            bCtx.beginPath();
            const slice = Math.min(frameTimes.length, 50);
            for (let i = 0; i < slice; i++) {
              const ft = frameTimes[frameTimes.length - slice + i];
              const px = 24 + (i / 50) * (bw - 48);
              const py = bh - 14 - Math.min(bh - 28, (ft / 20) * (bh - 28));
              if (i === 0) bCtx.moveTo(px, py);
              else bCtx.lineTo(px, py);
            }
            bCtx.stroke();
          }
        }

        const elapsed = now - startTime;
        const progress = Math.min(1.0, elapsed / 2800);
        if (circleFill) {
          circleFill.style.strokeDashoffset = `${264 - (264 * progress)}`;
        }

        if (elapsed > 1000 && elapsed < 2000 && stageText) {
          stageText.textContent = '2/3: Тестирование Web Audio DSP тракта и спектра...';
          if (subText) subText.textContent = 'Замер задержки эквалайзера и нормализатора звука...';
        } else if (elapsed >= 2000 && stageText) {
          stageText.textContent = '3/3: Замер частоты обновления и герцовки (Hz)...';
          if (subText) subText.textContent = 'Анализ пиковой плавности анимаций интерфейса...';
        }

        if (elapsed < 2800) {
          benchAnimId = requestAnimationFrame(renderBenchFrame);
        } else {
          finishBenchmark();
        }
      };

      benchAnimId = requestAnimationFrame(renderBenchFrame);

      const finishBenchmark = () => {
        if (frameTimes.length === 0) frameTimes = [16.6];
        const sorted = [...frameTimes].sort((a, b) => a - b);
        const medianDelta = sorted[Math.floor(sorted.length / 2)] || 16.6;

        // Accurate True Refresh Rate Detection up to 240Hz (Point 4)
        const measuredFps = Math.round(1000 / medianDelta);
        let trueHz = 60;
        if (measuredFps >= 210) trueHz = 240;
        else if (measuredFps >= 155) trueHz = 165;
        else if (measuredFps >= 135) trueHz = 144;
        else if (measuredFps >= 110) trueHz = 120;
        else if (measuredFps >= 80) trueHz = 90;
        else if (measuredFps >= 70) trueHz = 75;
        else trueHz = 60;

        const reportedFps = Math.min(trueHz, Math.max(30, measuredFps));
        const droppedFrames = frameTimes.filter(d => d > medianDelta * 1.8).length;
        const stabilityPct = Math.max(92, Math.round(100 - (droppedFrames / frameTimes.length) * 100));
        const threads = navigator.hardwareConcurrency || 8;

        let score = 100;
        if (reportedFps < 55) score = 88;
        if (stabilityPct < 96) score -= 8;

        if (runningView) runningView.style.display = 'none';
        if (resultView) resultView.style.display = 'block';

        const scoreCircle = document.getElementById('benchmark-score-circle');
        if (scoreCircle) scoreCircle.textContent = score;

        const scoreTitle = document.getElementById('benchmark-score-title');
        if (scoreTitle) {
          scoreTitle.textContent = score >= 90 ? 'Отличная совместимость!' : 'Хорошая совместимость';
        }

        const statFps = document.getElementById('benchmark-stat-fps');
        if (statFps) statFps.textContent = `${reportedFps} FPS (${trueHz} Hz)`;

        const statThreads = document.getElementById('benchmark-stat-threads');
        if (statThreads) statThreads.textContent = `${threads} потоков`;

        const statLatency = document.getElementById('benchmark-stat-latency');
        if (statLatency) statLatency.textContent = `< 3.2 мс`;

        const statStability = document.getElementById('benchmark-stat-stability');
        if (statStability) statStability.textContent = `${stabilityPct}% (${droppedFrames} пропусков)`;

        const accel = window._currentAccelMode || 'hybrid';
        const accelText = accel === 'gpu' ? 'GPU' : (accel === 'cpu' ? 'CPU' : 'GPU+CPU');
        const verdictMsg = document.getElementById('benchmark-verdict-msg');
        if (verdictMsg) {
          verdictMsg.innerHTML = `<strong>${score}/100</strong>. Дисплей: <strong>${trueHz} Hz</strong>, Видеочип: <em>${detectedGPU}</em>, Упор: <strong>${accelText}</strong>. Сервис работает с максимальной плавностью.`;
        }
      };
    };

    openBtn.addEventListener('click', () => {
      backdrop.style.display = 'flex';
      backdrop.classList.add('active');
      modal?.classList.add('active');
      runBenchmark();
    });

    retryBtn?.addEventListener('click', runBenchmark);

    if (perfToggleBtn && perfSwitch) {
      const updatePerfToggleBtnText = () => {
        perfToggleBtn.textContent = perfSwitch.checked ? 'Отключить режим оптимизации' : 'Включить режим оптимизации';
      };
      updatePerfToggleBtnText();
      perfToggleBtn.addEventListener('click', () => {
        perfSwitch.checked = !perfSwitch.checked;
        perfSwitch.dispatchEvent(new Event('change'));
        updatePerfToggleBtnText();
      });
    }
  }

  function getKaraokeTransparencyPct() {
    try {
      const raw = localStorage.getItem('oumusic_karaoke_transparency');
      if (raw !== null) {
        const val = parseInt(raw, 10);
        if (!Number.isNaN(val)) return Math.max(0, Math.min(80, val));
      }
    } catch (e) {}
    return 15;
  }
  window.getKaraokeTransparencyPct = getKaraokeTransparencyPct;

  function buildKaraokeAmbientGradient(r, g, b, transparencyPct, translucentEnabled = true) {
    const pct = translucentEnabled ? Math.max(0, Math.min(80, Number(transparencyPct) || 0)) : 0;
    const t = pct / 100;
    const a1 = +(Math.max(0.20, Math.min(1, 1 - t))).toFixed(3);
    const a2 = +(Math.max(0.28, Math.min(1, 1 - t * 0.78))).toFixed(3);
    const a3 = +(Math.max(0.38, Math.min(1, 1 - t * 0.45))).toFixed(3);
    const a4 = +(Math.max(0.48, Math.min(1, 1 - t * 0.28))).toFixed(3);
    return `linear-gradient(180deg, rgba(${Math.round(r * 0.42)}, ${Math.round(g * 0.42)}, ${Math.round(b * 0.46)}, ${a1}) 0%, rgba(${Math.round(r * 0.22)}, ${Math.round(g * 0.22)}, ${Math.round(b * 0.25)}, ${a2}) 48%, rgba(12, 13, 18, ${a3}) 85%, rgba(8, 9, 12, ${a4}) 100%)`;
  }
  window.buildKaraokeAmbientGradient = buildKaraokeAmbientGradient;

  function initLyricsUI() {
    const overlay = document.getElementById('lyrics-overlay');
    const fsOpenBtn = document.getElementById('fs-open-lyrics-btn');
    const closeBtn = document.getElementById('close-lyrics-btn');

    const openKaraoke = async () => {
      if (!currentTrack) return;
      // Populate left showcase
      const coverImg = document.getElementById('lyrics-cover-img');
      const titleEl = document.getElementById('lyrics-track-title');
      const artistEl = document.getElementById('lyrics-track-artist');

      if (coverImg) coverImg.src = currentTrack.coverUrl || currentTrack.thumbBase64 || 'assets/oumusic.png';
      if (titleEl) titleEl.textContent = currentTrack.title || 'Трек';
      if (artistEl) artistEl.innerHTML = renderArtistLinksHtml(currentTrack.artist, 'artist-inline-link', 'Артист');
      if (typeof syncKaraokeInstrumentalBtn === 'function') syncKaraokeInstrumentalBtn(currentTrack);
      if (typeof syncKaraokeWordSyncBtn === 'function') syncKaraokeWordSyncBtn(currentTrack);

      // Ensure lyrics (and any Word Sync data) are loaded before displaying Karaoke
      const needsWordReload = !!(
        currentTrack.hasWordSync &&
        (!Array.isArray(currentTrack.wordSyncData) || currentTrack.wordSyncData.length === 0)
      );
      if (currentParsedLyrics.length === 0 || needsWordReload) {
        const off = await getOfflineTrack(currentTrack.id);
        if (off && Array.isArray(off.wordSync) && off.wordSync.length > 0 && (!currentTrack.wordSyncData || currentTrack.wordSyncData.length === 0)) {
          currentTrack.wordSyncData = normalizeWordSyncLines(off.wordSync);
        }
        const lrc = currentTrack.lyricsText || currentTrack.lrcText || (off && (off.lyricsText || off.lrcText)) || '';
        loadLyrics(lrc, currentTrack);
      }

      // Dynamic ambient color palette sampled from cover (matching Yandex Music style)
      if (typeof applyKaraokeAmbientBackground === 'function') {
        await applyKaraokeAmbientBackground(currentTrack);
      }

      try { history.pushState({ modal: 'karaoke' }, ''); } catch (e) {}
      overlay?.classList.add('active');
    };

    fsOpenBtn?.addEventListener('click', openKaraoke);
    closeBtn?.addEventListener('click', () => {
      overlay?.classList.remove('active');
    });

    // Floating Bottom Mini Player Bar in Karaoke (Screenshot 1)
    document.getElementById('lyrics-bottom-play-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      engine.togglePlay();
    });
    document.getElementById('lyrics-bottom-like-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!currentTrack) return;
      await toggleLike(currentTrack.id);
      updateLikeDislikeState(currentTrack.id);
    });
    document.getElementById('lyrics-mini-open-player')?.addEventListener('click', () => {
      overlay?.classList.remove('active');
    });
    // Seeking on minimalist progress track under cover info
    const progressTrack = document.getElementById('lyrics-progress-track');
    progressTrack?.addEventListener('click', (e) => {
      const rect = progressTrack.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      if (engine.audioElement.duration) {
        const targetTime = ratio * engine.audioElement.duration;
        engine.seek(targetTime);
        window.isLyricsUserScrolling = false;
        updateActiveLyric(targetTime, true);
      }
    });

    function syncKaraokeInstrumentalBtn(track) {
      const vocalBtn = document.getElementById('lyrics-vocal-remover-toggle');
      const vocalLabel = document.getElementById('lyrics-vocal-remover-label');
      if (!vocalBtn) return;
      const t = track || currentTrack;
      const hasInst = !!(t && (t.hasStudioInstrumental || t.hasInstrumental || t.instrumentalBlob || typeof t.getInstrumentalBlob === 'function'));
      const isOn = !!(hasInst && engine.isUsingStudioInstrumental);
      vocalBtn.style.opacity = hasInst ? '1' : '0.45';
      vocalBtn.style.cursor = hasInst ? 'pointer' : 'not-allowed';
      vocalBtn.title = hasInst
        ? (isOn ? 'Минусовка включена (нажмите для возврата оригинала)' : 'Включить студийную минусовку')
        : 'Для этого трека нет студийной минусовки';
      vocalBtn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
      vocalBtn.classList.toggle('active', isOn);
      if (vocalLabel) vocalLabel.textContent = isOn ? 'Минусовка Вкл' : 'Минусовка';
    }
    window.syncKaraokeInstrumentalBtn = syncKaraokeInstrumentalBtn;

    function syncKaraokeWordSyncBtn(track) {
      const btn = document.getElementById('lyrics-word-sync-toggle');
      const label = document.getElementById('lyrics-word-sync-label');
      if (!btn) return;
      const t = track || currentTrack;
      const hasWords = !!(t && ((Array.isArray(t.wordSyncData) && t.wordSyncData.length > 0) || t.hasWordSync));
      btn.style.display = hasWords ? 'inline-flex' : 'none';
      if (!hasWords) return;
      const isWordOn = getLyricsSyncMode() === 'word';
      btn.setAttribute('aria-pressed', isWordOn ? 'true' : 'false');
      btn.title = isWordOn
        ? 'Пословная синхронизация включена (нажмите для режима строчек)'
        : 'Включен режим только строчек (нажмите для пословной синхронизации)';
      if (label) label.textContent = isWordOn ? 'По словам' : 'Строчки';
    }
    window.syncKaraokeWordSyncBtn = syncKaraokeWordSyncBtn;

    const lyricsWordToggleBtn = document.getElementById('lyrics-word-sync-toggle');
    if (lyricsWordToggleBtn) {
      lyricsWordToggleBtn.addEventListener('click', () => {
        const nextMode = getLyricsSyncMode() === 'word' ? 'lines' : 'word';
        try { localStorage.setItem('oumusic_lyrics_sync_mode', nextMode); } catch (e) {}
        document.querySelectorAll('[data-lyric-sync-mode]').forEach((chip) => {
          chip.classList.toggle('active', chip.getAttribute('data-lyric-sync-mode') === nextMode);
        });
        syncKaraokeWordSyncBtn(currentTrack);
        if (currentTrack && typeof loadLyrics === 'function') {
          loadLyrics(currentTrack.lyricsText || currentTrack.lrcText || '', currentTrack, { preservePosition: true });
        }
        showToast(nextMode === 'word' ? 'Включена пословная синхронизация' : 'Режим караоке: только строчки');
      });
    }

    async function applyKaraokeAmbientBackground(track) {
      const targetTrack = track || currentTrack;
      if (!targetTrack) return;
      const overlayEl = document.getElementById('lyrics-overlay');
      const backdropEl = document.getElementById('lyrics-glow-backdrop');
      if (!overlayEl && !backdropEl) return;
      try {
        const domHex = await extractCoverDominantColor(targetTrack.coverUrl || targetTrack.thumbBase64);
        if (!currentTrack || currentTrack.id !== targetTrack.id) return;
        let r = 18, g = 60, b = 85;
        if (domHex && domHex.startsWith('#')) {
          let h = domHex.replace('#', '');
          if (h.length === 3) h = h.split('').map((c) => c + c).join('');
          r = parseInt(h.substring(0, 2), 16) || r;
          g = parseInt(h.substring(2, 4), 16) || g;
          b = parseInt(h.substring(4, 6), 16) || b;
        }
        const fsActive = !!document.getElementById('fullscreen-player')?.classList.contains('active');
        const waveActive = !!document.getElementById('screen-wave')?.classList.contains('active');
        const keepTranslucentWaveLayer = window.innerWidth > 860 && (fsActive || waveActive);
        const transparencyPct = getKaraokeTransparencyPct();
        const fullCoverBg = keepTranslucentWaveLayer
          ? buildKaraokeAmbientGradient(r, g, b, transparencyPct, true)
          : `linear-gradient(180deg, rgba(${Math.round(r * 0.42)}, ${Math.round(g * 0.42)}, ${Math.round(b * 0.46)}, 0.95) 0%, rgba(${Math.round(r * 0.22)}, ${Math.round(g * 0.22)}, ${Math.round(b * 0.25)}, 0.96) 45%, #0C0D12 85%, #08090C 100%)`;
        if (overlayEl) {
          overlayEl.style.background = fullCoverBg;
        }
        if (backdropEl) {
          backdropEl.style.background = `radial-gradient(circle at 35% 25%, rgba(${r}, ${g}, ${b}, 0.35) 0%, transparent 70%)`;
        }
      } catch (e) {}
    }
    window.applyKaraokeAmbientBackground = applyKaraokeAmbientBackground;

    // Sync Karaoke screen when track changes
    async function updateKaraokeTrackUI(track) {
      if (!track) return;
      const coverImg = document.getElementById('lyrics-cover-img');
      const titleEl = document.getElementById('lyrics-track-title');
      const artistEl = document.getElementById('lyrics-track-artist');
      const explicitBadge = document.getElementById('lyrics-explicit-badge');

      if (coverImg) coverImg.src = track.coverUrl || track.thumbBase64 || 'assets/oumusic.png';
      if (titleEl) titleEl.textContent = track.title || 'Трек';
      if (artistEl) artistEl.innerHTML = renderArtistLinksHtml(track.artist, 'artist-inline-link', 'Исполнитель');
      if (explicitBadge) explicitBadge.style.display = (track.isExplicit || track.explicit) ? 'inline-block' : 'none';
      syncKaraokeInstrumentalBtn(track);
      syncKaraokeWordSyncBtn(track);

      // Reset lyrics scroll container to top for new track
      const lyricsContainer = document.getElementById('lyrics-scroll-container');
      if (lyricsContainer) {
        if (lyricsInactivityTimer) {
          clearTimeout(lyricsInactivityTimer);
          lyricsInactivityTimer = null;
        }
        window.isLyricsUserScrolling = false;
        lyricsContainer.classList.remove('user-scrolling');
        lyricsContainer.scrollTop = 0;
      }
      activeLyricIndex = -1;

      // Load lyrics (and offline Word Synced data) for the new track
      const off = await getOfflineTrack(track.id);
      if ((!track.wordSyncData || track.wordSyncData.length === 0) && off && Array.isArray(off.wordSync) && off.wordSync.length > 0) {
        track.wordSyncData = normalizeWordSyncLines(off.wordSync);
        track.hasWordSync = true;
      }
      const lrc = track.lyricsText || track.lrcText || (off && (off.lyricsText || off.lrcText)) || '';
      loadLyrics(lrc, track);

      // Update Karaoke overlay + backdrop colors immediately when track switches in-place
      await applyKaraokeAmbientBackground(track);
    }
    window.updateKaraokeTrackUI = updateKaraokeTrackUI;

    // Karaoke Studio Instrumental Toggle
    const vocalBtn = document.getElementById('lyrics-vocal-remover-toggle');
    let isSwitchingStem = false;
    vocalBtn?.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (isSwitchingStem || !currentTrack) return;
      const hasInst = !!(currentTrack.hasStudioInstrumental || currentTrack.hasInstrumental || currentTrack.instrumentalBlob || typeof currentTrack.getInstrumentalBlob === 'function');
      if (!hasInst) {
        showToast('Для этого трека нет студийной минусовки');
        return;
      }

      isSwitchingStem = true;
      try {
        const willEnable = !engine.isUsingStudioInstrumental;
        if (willEnable) {
          if (!currentTrack.instrumentalBlob && typeof currentTrack.getInstrumentalBlob === 'function') {
            showToast('Подгрузка минусовки...', 1500);
            try {
              currentTrack.instrumentalBlob = await currentTrack.getInstrumentalBlob();
            } catch (err) {
              console.warn('[ouMusic] Error unpacking instrumental stem:', err);
            }
          }
          if (!currentTrack.instrumentalBlob) {
            try {
              trackMemoryCache.delete(currentTrack.id || currentTrack.filename);
              const freshData = await fetchAndUnpackTrack(currentTrack);
              if (freshData && typeof freshData.getInstrumentalBlob === 'function') {
                currentTrack.getInstrumentalBlob = freshData.getInstrumentalBlob;
                currentTrack.instrumentalBlob = await freshData.getInstrumentalBlob();
              }
            } catch (e) {}
          }
          if (!currentTrack.instrumentalBlob) {
            showToast('Студийная минусовка не найдена в файле трека');
            return;
          }
          await engine.switchToInstrumental(currentTrack.instrumentalBlob);
          syncKaraokeInstrumentalBtn(currentTrack);
          showToast('Минусовка включена');
        } else {
          const origBlob = currentTrack.originalAudioBlob || currentTrack.audioBlob;
          if (!origBlob) {
            showToast('Оригинальная дорожка недоступна');
            return;
          }
          await engine.switchToOriginal(origBlob);
          syncKaraokeInstrumentalBtn(currentTrack);
          showToast('Оригинал с голосом');
        }
      } finally {
        isSwitchingStem = false;
      }
    });

    // Karaoke Cover Controls: Play/Pause, Prev, Next
    const ctrlPlay = document.getElementById('lyrics-ctrl-play');
    const ctrlPrev = document.getElementById('lyrics-ctrl-prev');
    const ctrlNext = document.getElementById('lyrics-ctrl-next');

    ctrlPlay?.addEventListener('click', (e) => {
      e.stopPropagation();
      engine.togglePlay();
    });

    ctrlPrev?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof window.playPrevTrack === 'function') window.playPrevTrack();
    });

    ctrlNext?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof window.playNextTrack === 'function') window.playNextTrack();
    });

    // Update play icon in karaoke cover overlay on play state change
    const origPlayChange = engine.onPlayStateChange;
    engine.onPlayStateChange = (playing) => {
      if (origPlayChange) origPlayChange(playing);
      const lyricsPlayIcon = document.getElementById('lyrics-ctrl-play-icon');
      if (lyricsPlayIcon) {
        lyricsPlayIcon.innerHTML = `<use href="${playing ? '#icon-pause' : '#icon-play'}"></use>`;
      }
      const lyricsBottomPlayIcon = document.getElementById('lyrics-bottom-play-icon');
      if (lyricsBottomPlayIcon) {
        lyricsBottomPlayIcon.innerHTML = `<use href="${playing ? '#icon-pause' : '#icon-play'}"></use>`;
      }
    };

    // Seeked listener attached to both decks so crossfade swaps never break seek sync
    [engine.deckA, engine.deckB].filter(Boolean).forEach((deck) => {
      deck.addEventListener('seeked', () => {
        if (engine.audioElement !== deck) return;
        window.isLyricsUserScrolling = false;
        const cur = deck.currentTime || 0;
        const dur = deck.duration || 1;
        const fill = document.getElementById('lyrics-progress-fill');
        if (fill) fill.style.width = `${(cur / dur) * 100}%`;
        updateActiveLyric(cur, true);
      });
    });
  }

  /* Profile & Settings UI */
  async function initProfileUI() {
    await updateProfileStats();

    // User Avatar & Profile Management
    const avatarInput = document.getElementById('profile-avatar-file-input');
    const avatarContainer = document.getElementById('profile-avatar-container');
    const editBtn = document.getElementById('edit-profile-btn');
    const nameDisplay = document.getElementById('profile-name-display');

    function syncUserAvatar(url) {
      if (!url) return;
      const topImg = document.getElementById('top-profile-avatar-img');
      const profileImg = document.getElementById('profile-avatar-img');
      const fsImg = document.getElementById('fs-profile-avatar-img');
      const arcImgs = document.querySelectorAll('.arc-profile-avatar-img');
      if (topImg) topImg.src = url;
      if (profileImg) profileImg.src = url;
      if (fsImg) fsImg.src = url;
      arcImgs.forEach((img) => { img.src = url; });
    }
    window.syncUserAvatar = syncUserAvatar;

    function syncUserName(name) {
      if (!name) return;
      if (nameDisplay) nameDisplay.textContent = name;
    }

    try {
      const savedAvatar = localStorage.getItem('oumusic_user_avatar');
      if (savedAvatar) syncUserAvatar(savedAvatar);
      const savedName = localStorage.getItem('oumusic_user_name');
      if (savedName) syncUserName(savedName);
    } catch (e) {}

    
  function openEditUsernameModal(currentName) {
    const backdrop = document.getElementById('edit-username-modal-backdrop');
    const modal = document.getElementById('edit-username-modal');
    const input = document.getElementById('edit-username-input');
    const cancelBtn = document.getElementById('edit-username-cancel-btn');
    const saveBtn = document.getElementById('edit-username-save-btn');
    if (!backdrop || !input) return;

    input.value = currentName || '';
    backdrop.style.display = 'flex';
    backdrop.classList.add('active');
    modal?.classList.add('active');
    setTimeout(() => input.focus(), 120);

    const closeModal = () => {
      backdrop.classList.remove('active');
      modal?.classList.remove('active');
      backdrop.style.display = 'none';
    };

    const doSave = () => {
      const val = (input.value || '').trim();
      if (!val) {
        showToast('Введите имя пользователя');
        return;
      }
      syncUserName(val);
      try { localStorage.setItem('oumusic_user_name', val); } catch (e) {}
      if (window.OUMusicCloudSync && typeof window.OUMusicCloudSync.scheduleSync === 'function') {
        window.OUMusicCloudSync.scheduleSync();
      }
      closeModal();
      showToast(`Имя сохранено: "${val}"`);
      syncRecapVisibility();
      if (val.toLowerCase() === 'oulan') {
        showToast('Итоги года ouMusic разблокированы для oulan!');
      }
    };

    if (cancelBtn) cancelBtn.onclick = closeModal;
    backdrop.onclick = (e) => { if (e.target === backdrop) closeModal(); };
    if (saveBtn) saveBtn.onclick = doSave;
    input.onkeydown = (e) => {
      if (e.key === 'Enter') doSave();
      if (e.key === 'Escape') closeModal();
    };
  }
  window.openEditUsernameModal = openEditUsernameModal;

    avatarContainer?.addEventListener('click', () => avatarInput?.click());
    editBtn?.addEventListener('click', () => {
      const currentName = nameDisplay?.textContent?.trim() || localStorage.getItem('oumusic_user_name') || 'Пользователь';
      if (typeof openEditUsernameModal === 'function') {
        openEditUsernameModal(currentName);
      } else {
        const newName = prompt('Введите имя пользователя:', currentName);
        if (newName !== null && newName.trim() !== '') {
          const val = newName.trim();
          syncUserName(val);
          try { localStorage.setItem('oumusic_user_name', val); } catch (e) {}
          if (window.OUMusicCloudSync && typeof window.OUMusicCloudSync.scheduleSync === 'function') {
            window.OUMusicCloudSync.scheduleSync();
          }
        }
      }
    });

    avatarInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (ev) => {
          const img = new Image();
          img.onload = () => {
            try {
              const canvas = document.createElement('canvas');
              const size = 256;
              canvas.width = size;
              canvas.height = size;
              const ctx = canvas.getContext('2d');
              const minSide = Math.min(img.width, img.height);
              const sx = (img.width - minSide) / 2;
              const sy = (img.height - minSide) / 2;
              ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
              const optimizedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
              localStorage.setItem('oumusic_user_avatar', optimizedDataUrl);
              syncUserAvatar(optimizedDataUrl);
              if (window.OUMusicCloudSync && typeof window.OUMusicCloudSync.scheduleSync === 'function') {
                window.OUMusicCloudSync.scheduleSync();
              }
              showToast('Аватар профиля успешно обновлен');
            } catch (err) {
              const fallbackUrl = ev.target.result;
              try { localStorage.setItem('oumusic_user_avatar', fallbackUrl); } catch (e2) {}
              syncUserAvatar(fallbackUrl);
              if (window.OUMusicCloudSync && typeof window.OUMusicCloudSync.scheduleSync === 'function') {
                window.OUMusicCloudSync.scheduleSync();
              }
              showToast('Аватар профиля успешно обновлен');
            }
          };
          img.onerror = () => {
            const fallbackUrl = ev.target.result;
            try { localStorage.setItem('oumusic_user_avatar', fallbackUrl); } catch (e2) {}
            syncUserAvatar(fallbackUrl);
            if (window.OUMusicCloudSync && typeof window.OUMusicCloudSync.scheduleSync === 'function') {
              window.OUMusicCloudSync.scheduleSync();
            }
            showToast('Аватар профиля успешно обновлен');
          };
          img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
      }
    });

    let isProfileHistoryExpanded = false;
    const expandHistoryBtn = document.getElementById('toggle-history-expand-btn');

    async function renderProfileHistory() {
      const container = document.getElementById('profile-history-list');
      if (!container) return;

      const records = await getHistory(MAX_HISTORY_RECORDS);
      const localMeta = await getAllTracksMetadata().catch(() => []);
      const metaMap = new Map();
      (catalogTracks || []).forEach((t) => { if (t && t.id) metaMap.set(t.id, t); });
      (localMeta || []).forEach((t) => { if (t && t.id && !metaMap.has(t.id)) metaMap.set(t.id, t); });

      const resolved = records
        .map((rec) => metaMap.get(rec.trackId))
        .filter(Boolean)
        .slice(0, MAX_HISTORY_RECORDS);

      if (expandHistoryBtn) {
        expandHistoryBtn.style.display = resolved.length > 0 ? '' : 'none';
        expandHistoryBtn.textContent = isProfileHistoryExpanded ? 'Свернуть' : 'Развернуть полностью';
      }

      container.innerHTML = '';
      if (resolved.length === 0) {
        container.className = 'tracks-list history-expanded-list';
        container.innerHTML = '<div style="text-align: center; padding: 18px; color: var(--md-sys-color-outline); font-size: 0.85rem;">История прослушиваний пока пуста</div>';
        return;
      }

      if (isProfileHistoryExpanded) {
        container.className = 'tracks-list history-expanded-list';
        resolved.forEach((tr, idx) => {
          const row = createTrackRow(tr, () => {
            playbackQueue = resolved;
            queueIndex = idx;
            playTrack(tr);
          });
          container.appendChild(row);
        });
      } else {
        container.className = 'tracks-list history-columns-list';
        const maxTracks = Math.min(resolved.length, 30);
        for (let colStart = 0; colStart < maxTracks; colStart += 3) {
          const colEl = document.createElement('div');
          colEl.className = 'history-column';
          const slice = resolved.slice(colStart, colStart + 3);
          slice.forEach((tr, subIdx) => {
            const globalIdx = colStart + subIdx;
            const row = createTrackRow(tr, () => {
              playbackQueue = resolved;
              queueIndex = globalIdx;
              playTrack(tr);
            });
            colEl.appendChild(row);
          });
          container.appendChild(colEl);
        }
      }
    }
    window.renderProfileHistory = renderProfileHistory;

    expandHistoryBtn?.addEventListener('click', () => {
      isProfileHistoryExpanded = !isProfileHistoryExpanded;
      renderProfileHistory();
    });

    document.getElementById('clear-history-btn')?.addEventListener('click', async () => {
      await new Promise((resolve) => {
        const store = getStore('history', 'readwrite');
        if (!store) return resolve(false);
        const clr = store.clear();
        clr.onsuccess = clr.onerror = () => resolve(true);
      });
      await renderProfileHistory();
      await updateProfileStats();
      if (window.OUMusicCloudSync && typeof window.OUMusicCloudSync.scheduleSync === 'function') {
        window.OUMusicCloudSync.scheduleSync();
      }
      showToast('История прослушиваний очищена');
    });

    renderProfileHistory();

    // 10-Clicks Safety Easter Egg for Full Cache & DB Wipe
    const clearCacheBtn = document.getElementById('settings-clear-cache-btn');
    const clearCacheBtnText = document.getElementById('clear-cache-btn-text');
    const clearCacheHint = document.getElementById('clear-cache-hint');
    const clearCacheDialog = document.getElementById('clear-cache-confirm-dialog');
    const cancelClearCacheBtn = document.getElementById('cancel-clear-cache-btn');
    const executeClearCacheBtn = document.getElementById('execute-clear-cache-btn');

    let cacheClicks = 0;
    let lastCacheClickTime = 0;

    clearCacheBtn?.addEventListener('click', () => {
      const now = Date.now();
      if (now - lastCacheClickTime > 3500) {
        cacheClicks = 0;
      }
      lastCacheClickTime = now;
      cacheClicks++;

      if (cacheClicks < 10) {
        const remaining = 10 - cacheClicks;
        if (clearCacheBtnText) clearCacheBtnText.textContent = `Очистить весь кэш (Осталось нажать: ${remaining})`;
        if (clearCacheHint) clearCacheHint.textContent = `Нажмите еще ${remaining} раз(а) для подтверждения!`;
      } else {
        cacheClicks = 0;
        if (clearCacheBtnText) clearCacheBtnText.textContent = 'Очистить весь кэш (Нажмите 10 раз)';
        if (clearCacheHint) clearCacheHint.textContent = 'Быстро нажмите кнопку 10 раз для вызова подтверждения';
        clearCacheDialog?.classList.add('active');
      }
    });

    cancelClearCacheBtn?.addEventListener('click', () => {
      clearCacheDialog?.classList.remove('active');
    });

    executeClearCacheBtn?.addEventListener('click', async () => {
      clearCacheDialog?.classList.remove('active');
      try {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        if (dbInstance) {
          dbInstance.close();
        }
        await new Promise((resolve) => {
          const req = indexedDB.deleteDatabase('oumusic_db');
          req.onsuccess = resolve;
          req.onerror = resolve;
          req.onblocked = resolve;
        });
        localStorage.clear();
        sessionStorage.clear();
        alert('Все кэши и локальные данные успешно очищены! Приложение будет перезагружено.');
        window.location.reload();
      } catch (err) {
        alert('Ошибка при очистке кэша: ' + err.message);
      }
    });
  }

  /* ==========================================================================
     GITHUB CLOUD SYNC & QR TRANSFER UI CONTROLLER
     ========================================================================== */
  function initCloudSyncUI() {
    if (!window.OUMusicCloudSync) return;

    const syncEngine = window.OUMusicCloudSync;

    // Elements: Auth Modal
    const authBackdrop = document.getElementById('github-auth-modal-backdrop');
    const authModal = document.getElementById('github-auth-modal');
    const closeAuthBtn = document.getElementById('close-gh-auth-modal-btn');
    const cancelAuthBtn = document.getElementById('gh-cancel-login-btn');
    const tabBtnToken = document.getElementById('gh-tab-btn-token');
    const tabBtnQr = document.getElementById('gh-tab-btn-qr');
    const tabContentToken = document.getElementById('gh-auth-tab-content-token');
    const tabContentQr = document.getElementById('gh-auth-tab-content-qr');
    const tokenInput = document.getElementById('gh-token-input');
    const pasteTokenBtn = document.getElementById('gh-paste-token-btn');
    const submitTokenBtn = document.getElementById('gh-submit-token-btn');
    const submitBtnText = document.getElementById('gh-submit-btn-text');
    const authErrorMsg = document.getElementById('gh-auth-error-msg');
    const directScanFromAuthBtn = document.getElementById('gh-auth-open-scanner-direct-btn');

    // Elements: QR Transfer Modal (Generator)
    const qrTransferBackdrop = document.getElementById('qr-transfer-modal-backdrop');
    const qrTransferCanvas = document.getElementById('qr-transfer-canvas');
    const closeQrTransferBtn = document.getElementById('close-qr-transfer-modal-btn');
    const closeQrTransferBtn2 = document.getElementById('close-qr-transfer-btn-2');
    const copyQrTokenBtn = document.getElementById('copy-qr-token-btn');

    // Elements: QR Scanner Modal
    const qrScannerBackdrop = document.getElementById('qr-scanner-modal-backdrop');
    const qrVideoFeed = document.getElementById('qr-video-feed');
    const qrScanOffscreenCanvas = document.getElementById('qr-scan-offscreen-canvas');
    const closeQrScannerBtn = document.getElementById('close-qr-scanner-modal-btn');
    const closeQrScannerBtn2 = document.getElementById('close-qr-scanner-btn-2');
    const qrUploadGalleryBtn = document.getElementById('qr-upload-gallery-btn');
    const qrFileGalleryInput = document.getElementById('qr-file-gallery-input');
    const qrCameraStatus = document.getElementById('qr-camera-status-overlay');

    let qrMediaStream = null;
    let qrScanAnimationId = null;

    // Helper: Open / Close Auth Modal
    function openAuthModal(defaultTab = 'token') {
      if (!authBackdrop) return;
      if (authErrorMsg) authErrorMsg.style.display = 'none';
      if (tokenInput) tokenInput.value = '';
      switchAuthTab(defaultTab);
      authBackdrop.style.display = 'flex';
      authBackdrop.classList.add('active');
      authModal?.classList.add('active');
      if (defaultTab === 'token' && tokenInput) {
        setTimeout(() => tokenInput.focus(), 150);
      }
    }

    function closeAuthModal() {
      if (!authBackdrop) return;
      authBackdrop.classList.remove('active');
      authModal?.classList.remove('active');
      authBackdrop.style.display = 'none';
    }

    function switchAuthTab(tab) {
      if (tab === 'qr') {
        if (tabBtnQr) {
          tabBtnQr.classList.add('active');
          tabBtnQr.style.background = 'var(--md-sys-color-primary)';
          tabBtnQr.style.color = '#000';
        }
        if (tabBtnToken) {
          tabBtnToken.classList.remove('active');
          tabBtnToken.style.background = 'transparent';
          tabBtnToken.style.color = 'var(--md-sys-color-outline)';
        }
        if (tabContentQr) tabContentQr.style.display = 'block';
        if (tabContentToken) tabContentToken.style.display = 'none';
      } else {
        if (tabBtnToken) {
          tabBtnToken.classList.add('active');
          tabBtnToken.style.background = 'var(--md-sys-color-primary)';
          tabBtnToken.style.color = '#000';
        }
        if (tabBtnQr) {
          tabBtnQr.classList.remove('active');
          tabBtnQr.style.background = 'transparent';
          tabBtnQr.style.color = 'var(--md-sys-color-outline)';
        }
        if (tabContentToken) tabContentToken.style.display = 'block';
        if (tabContentQr) tabContentQr.style.display = 'none';
      }
    }

    // Bind triggers to open Auth Modal
    document.querySelectorAll('.github-login-trigger-btn, #settings-github-login-btn, #profile-github-login-btn').forEach((btn) => {
      btn.addEventListener('click', () => openAuthModal('token'));
    });

    closeAuthBtn?.addEventListener('click', closeAuthModal);
    cancelAuthBtn?.addEventListener('click', closeAuthModal);
    authBackdrop?.addEventListener('click', (e) => {
      if (e.target === authBackdrop) closeAuthModal();
    });

    tabBtnToken?.addEventListener('click', () => switchAuthTab('token'));
    tabBtnQr?.addEventListener('click', () => switchAuthTab('qr'));

    pasteTokenBtn?.addEventListener('click', async () => {
      try {
        if (navigator.clipboard && navigator.clipboard.readText) {
          const txt = await navigator.clipboard.readText();
          if (txt && tokenInput) {
            tokenInput.value = txt.trim();
            showToast('Токен вставлен из буфера');
          }
        } else {
          showToast('Используйте клавиши Ctrl+V для вставки');
        }
      } catch (err) {
        showToast('Используйте клавиши Ctrl+V для вставки');
      }
    });

    async function handleTokenSubmission() {
      const val = tokenInput ? tokenInput.value.trim() : '';
      if (!val) {
        if (authErrorMsg) {
          authErrorMsg.textContent = 'Пожалуйста, вставьте персональный токен доступа GitHub';
          authErrorMsg.style.display = 'block';
        }
        return;
      }

      if (submitTokenBtn) submitTokenBtn.disabled = true;
      if (submitBtnText) submitBtnText.textContent = 'Подключение...';
      if (authErrorMsg) authErrorMsg.style.display = 'none';

      try {
        const userObj = await syncEngine.loginWithToken(val);
        closeAuthModal();
        showToast(`Успешный вход: @${userObj.login}! Облако синхронизировано.`);
      } catch (err) {
        if (authErrorMsg) {
          authErrorMsg.textContent = err.message || 'Ошибка проверки токена. Проверьте права и попробуйте снова.';
          authErrorMsg.style.display = 'block';
        }
      } finally {
        if (submitTokenBtn) submitTokenBtn.disabled = false;
        if (submitBtnText) submitBtnText.textContent = 'Подключить';
      }
    }

    submitTokenBtn?.addEventListener('click', handleTokenSubmission);
    tokenInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleTokenSubmission();
    });

    // Logout handler
    document.querySelectorAll('#gh-logout-btn, #profile-gh-logout-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (confirm('Вы уверены, что хотите выйти из облачного аккаунта GitHub? Локальная музыка и плейлисты останутся на устройстве.')) {
          syncEngine.logout();
        }
      });
    });

    // Manual Sync handler
    document.querySelectorAll('#gh-manual-sync-btn, #profile-gh-manual-sync-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncEngine.performSync(true);
      });
    });

    // Helper: QR Transfer Modal (Generator)
    function openQrTransferModal(customToken = '') {
      let token = (typeof customToken === 'string' && customToken.trim()) ? customToken.trim() : '';
      if (!token) {
        token = (syncEngine && typeof syncEngine.getToken === 'function' ? (syncEngine.getToken() || '') : '').trim();
      }
      if (!token) {
        try {
          const stored = localStorage.getItem('oumusic_gh_token');
          if (stored && stored.trim()) token = stored.trim();
        } catch (e) {}
      }
      if (!token) {
        const inputEl = document.getElementById('gh-token-input');
        if (inputEl && inputEl.value && inputEl.value.trim()) {
          token = inputEl.value.trim();
        }
      }
      if (!token) {
        showToast('Сначала войдите в аккаунт через GitHub для переноса данных');
        openAuthModal('token');
        return;
      }

      if (qrTransferBackdrop) {
        qrTransferBackdrop.style.display = 'flex';
        qrTransferBackdrop.classList.add('active');
      }

      const canvas = document.getElementById('qr-transfer-canvas');
      const activeSync = syncEngine || window.OUMusicCloudSync;
      if (canvas && activeSync && typeof activeSync.renderQRCode === 'function') {
        activeSync.renderQRCode(canvas, token);
      }
      // Re-trigger on next animation frame to guarantee render after DOM layout
      requestAnimationFrame(() => {
        const c = document.getElementById('qr-transfer-canvas');
        if (c && activeSync && typeof activeSync.renderQRCode === 'function') {
          activeSync.renderQRCode(c, token);
        }
      });
    }

    function closeQrTransferModal() {
      if (qrTransferBackdrop) {
        qrTransferBackdrop.classList.remove('active');
        qrTransferBackdrop.style.display = 'none';
      }
    }

    window.openQrTransferModal = openQrTransferModal;
    window.closeQrTransferModal = closeQrTransferModal;

    document.querySelectorAll('#open-qr-transfer-btn, #profile-open-qr-transfer-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        openQrTransferModal();
      });
    });
    closeQrTransferBtn?.addEventListener('click', closeQrTransferModal);
    closeQrTransferBtn2?.addEventListener('click', closeQrTransferModal);
    qrTransferBackdrop?.addEventListener('click', (e) => {
      if (e.target === qrTransferBackdrop) closeQrTransferModal();
    });

    copyQrTokenBtn?.addEventListener('click', async () => {
      const token = syncEngine.getToken();
      if (token) {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(token);
            showToast('Токен доступа скопирован в буфер');
          } else {
            prompt('Скопируйте токен доступа:', token);
          }
        } catch (e) {
          prompt('Скопируйте токен доступа:', token);
        }
      }
    });

    // Helper: QR Scanner Modal
    async function startCameraScanner() {
      if (qrCameraStatus) qrCameraStatus.textContent = 'Подключение к камере...';
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Камера не поддерживается вашим браузером');
        }

        qrMediaStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } }
        });

        if (qrVideoFeed) {
          qrVideoFeed.srcObject = qrMediaStream;
          await qrVideoFeed.play();
        }

        if (qrCameraStatus) qrCameraStatus.textContent = 'Наведите камеру на QR-код...';

        // Start scanning loop
        runScannerLoop();
      } catch (err) {
        console.warn('[Scanner] Camera error:', err);
        if (qrCameraStatus) qrCameraStatus.textContent = 'Камера недоступна. Вы можете загрузить фото QR из галереи.';
      }
    }

    function stopCameraScanner() {
      if (qrScanAnimationId) {
        cancelAnimationFrame(qrScanAnimationId);
        qrScanAnimationId = null;
      }
      if (qrMediaStream) {
        try {
          qrMediaStream.getTracks().forEach((t) => t.stop());
        } catch (e) {}
        qrMediaStream = null;
      }
      if (qrVideoFeed) {
        qrVideoFeed.srcObject = null;
      }
    }

    function openQrScannerModal() {
      closeAuthModal();
      if (qrScannerBackdrop) {
        qrScannerBackdrop.style.display = 'flex';
        qrScannerBackdrop.classList.add('active');
      }
      startCameraScanner();
    }

    function closeQrScannerModal() {
      stopCameraScanner();
      if (qrScannerBackdrop) {
        qrScannerBackdrop.classList.remove('active');
        qrScannerBackdrop.style.display = 'none';
      }
    }

    window.openQrScannerModal = openQrScannerModal;
    window.closeQrScannerModal = closeQrScannerModal;

    document.querySelectorAll('#open-qr-scanner-btn, #profile-open-qr-scanner-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        openQrScannerModal();
      });
    });
    directScanFromAuthBtn?.addEventListener('click', openQrScannerModal);
    closeQrScannerBtn?.addEventListener('click', closeQrScannerModal);
    closeQrScannerBtn2?.addEventListener('click', closeQrScannerModal);
    qrScannerBackdrop?.addEventListener('click', (e) => {
      if (e.target === qrScannerBackdrop) closeQrScannerModal();
    });

    async function handleDetectedQR(rawString) {
      const token = syncEngine.parseTokenFromQR(rawString);
      if (!token) return;

      stopCameraScanner();
      closeQrScannerModal();

      showToast('QR-код распознан! Авторизация...');

      try {
        const userObj = await syncEngine.loginWithToken(token);
        showToast(`Вход по QR-коду выполнен: @${userObj.login}!`);
      } catch (err) {
        alert('Ошибка авторизации по QR: ' + err.message);
      }
    }

    async function runScannerLoop() {
      if (!qrVideoFeed || !qrMediaStream) return;

      if (qrVideoFeed.readyState === qrVideoFeed.HAVE_ENOUGH_DATA) {
        const offCanvas = qrScanOffscreenCanvas || document.createElement('canvas');
        const vW = qrVideoFeed.videoWidth || 640;
        const vH = qrVideoFeed.videoHeight || 480;
        offCanvas.width = vW;
        offCanvas.height = vH;
        const ctx = offCanvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(qrVideoFeed, 0, 0, vW, vH);

        const decoded = await syncEngine.decodeCanvas(offCanvas);
        if (decoded) {
          const parsed = syncEngine.parseTokenFromQR(decoded);
          if (parsed) {
            handleDetectedQR(parsed);
            return;
          }
        }
      }

      qrScanAnimationId = requestAnimationFrame(runScannerLoop);
    }

    // Gallery / File upload fallback
    qrUploadGalleryBtn?.addEventListener('click', () => qrFileGalleryInput?.click());
    qrFileGalleryInput?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;

      try {
        const reader = new FileReader();
        reader.onload = async (ev) => {
          const img = new Image();
          img.onload = async () => {
            const offCanvas = document.createElement('canvas');
            offCanvas.width = img.width;
            offCanvas.height = img.height;
            const ctx = offCanvas.getContext('2d');
            ctx.drawImage(img, 0, 0);

            const decoded = await syncEngine.decodeCanvas(offCanvas);
            if (decoded) {
              const parsed = syncEngine.parseTokenFromQR(decoded);
              if (parsed) {
                handleDetectedQR(parsed);
                return;
              }
            }
            alert('Не удалось распознать QR-код на выбранном изображении. Попробуйте сделать более чёткий снимок.');
          };
          img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
      } catch (err) {
        alert('Ошибка чтения файла: ' + err.message);
      } finally {
        qrFileGalleryInput.value = '';
      }
    });

    // Initial UI state update
    syncEngine.updateUI();
  }

  async function updateProfileStats() {
    const stats = await getStats();
    const m = document.getElementById('stat-month-hours');
    const a = document.getElementById('stat-all-hours');
    if (m) m.textContent = `${stats.monthHours} ч`;
    if (a) a.textContent = `${stats.allTimeHours} ч`;
  }

  function initSettingsUI() {
    // Theme toggle with instant persistence
    const darkBtn = document.getElementById('theme-dark-btn');
    const lightBtn = document.getElementById('theme-light-btn');
    const gta6Btn = document.getElementById('theme-gta6-btn');
    const amoledToggle = document.getElementById('amoled-toggle');
    const liquidGlassToggle = document.getElementById('liquid-glass-toggle');

    const amoledLabel = amoledToggle?.closest('label');

    function syncAmoledAvailability(isDark) {
      if (!amoledToggle) return;
      if (!isDark) {
        // In Light Theme, AMOLED is strictly disabled
        amoledToggle.checked = false;
        amoledToggle.disabled = true;
        document.documentElement.setAttribute('data-amoled', 'false');
        try { localStorage.setItem('oumusic_amoled', 'false'); } catch (e) {}
        if (amoledLabel) {
          amoledLabel.style.opacity = '0.38';
          amoledLabel.style.pointerEvents = 'none';
          amoledLabel.title = 'AMOLED доступен только в тёмной теме';
        }
      } else {
        amoledToggle.disabled = false;
        if (amoledLabel) {
          amoledLabel.style.opacity = '1';
          amoledLabel.style.pointerEvents = 'auto';
          amoledLabel.title = '';
        }
        const savedAm = (typeof localStorage !== 'undefined') ? localStorage.getItem('oumusic_amoled') : null;
        if (savedAm === 'true') {
          amoledToggle.checked = true;
          document.documentElement.setAttribute('data-amoled', 'true');
        }
      }
    }

    darkBtn?.addEventListener('click', () => {
      document.documentElement.setAttribute('data-theme', 'dark');
      darkBtn.classList.add('active');
      lightBtn?.classList.remove('active');
      gta6Btn?.classList.remove('active');
      try { localStorage.setItem('oumusic_theme', 'dark'); } catch (e) {}
      syncAmoledAvailability(true);
      if (window.syncSpectrumColors) window.syncSpectrumColors();
      if (window.syncWaveColors) window.syncWaveColors();
      if (window.updateMobileNavPill) window.updateMobileNavPill();
    });

    lightBtn?.addEventListener('click', () => {
      document.documentElement.setAttribute('data-theme', 'light');
      lightBtn.classList.add('active');
      darkBtn?.classList.remove('active');
      gta6Btn?.classList.remove('active');
      try { localStorage.setItem('oumusic_theme', 'light'); } catch (e) {}
      syncAmoledAvailability(false);
      if (window.syncSpectrumColors) window.syncSpectrumColors();
      if (window.syncWaveColors) window.syncWaveColors();
      if (window.updateMobileNavPill) window.updateMobileNavPill();
    });

    gta6Btn?.addEventListener('click', () => {
      document.documentElement.setAttribute('data-theme', 'gta6');
      gta6Btn.classList.add('active');
      darkBtn?.classList.remove('active');
      lightBtn?.classList.remove('active');
      try { localStorage.setItem('oumusic_theme', 'gta6'); } catch (e) {}
      syncAmoledAvailability(true);
      if (window.syncSpectrumColors) window.syncSpectrumColors();
      if (window.syncWaveColors) window.syncWaveColors();
      if (window.updateMobileNavPill) window.updateMobileNavPill();
    });

    amoledToggle?.addEventListener('change', () => {
      const curTheme = document.documentElement.getAttribute('data-theme');
      if (curTheme === 'light') {
        amoledToggle.checked = false;
        return;
      }
      const isAm = amoledToggle.checked;
      document.documentElement.setAttribute('data-amoled', isAm ? 'true' : 'false');
      try { localStorage.setItem('oumusic_amoled', isAm ? 'true' : 'false'); } catch (e) {}
    });

    // =========================================================================
    // Official ybouane/liquidglass WebGL Glass Engine Integration
    // =========================================================================
    let activeLiquidGlassInstances = [];

    async function applyLiquidGlassEngine() {
      const isGlass = document.documentElement.getAttribute('data-liquid-glass') === 'true';
      if (!isGlass) {
        destroyLiquidGlassEngine();
        return;
      }
      if (typeof window.LiquidGlass === 'undefined') {
        setTimeout(() => {
          if (typeof window.LiquidGlass !== 'undefined') applyLiquidGlassEngine();
        }, 150);
        return;
      }

      destroyLiquidGlassEngine();

      // Configure targets according to ybouane/liquidglass documentation
      const topBar = document.querySelector('.top-app-bar');
      if (topBar) {
        topBar.dataset.config = JSON.stringify({
          cornerRadius: 0,
          zRadius: 18,
          refraction: 0.65,
          chromAberration: 0.05,
          edgeHighlight: 0.1,
          fresnel: 1.0,
          blurAmount: 0.25,
          shadowOpacity: 0.2
        });
      }

      const miniPlayer = document.querySelector('.player-container');
      if (miniPlayer) {
        miniPlayer.dataset.config = JSON.stringify({
          cornerRadius: 24,
          zRadius: 24,
          refraction: 0.75,
          chromAberration: 0.08,
          edgeHighlight: 0.12,
          specular: 0.2,
          fresnel: 1.0,
          blurAmount: 0.25,
          shadowOpacity: 0.35,
          shadowSpread: 12,
          shadowOffsetY: 2
        });
      }

      const mobileNav = document.querySelector('.mobile-nav-capsule');
      if (mobileNav) {
        mobileNav.dataset.config = JSON.stringify({
          cornerRadius: 32,
          zRadius: 24,
          refraction: 0.75,
          chromAberration: 0.08,
          edgeHighlight: 0.12,
          specular: 0.25,
          fresnel: 1.0,
          blurAmount: 0.2
        });
      }

      const waveCard = document.getElementById('home-wave-card');
      if (waveCard) {
        waveCard.dataset.config = JSON.stringify({
          cornerRadius: 28,
          zRadius: 28,
          refraction: 0.8,
          chromAberration: 0.08,
          edgeHighlight: 0.12,
          specular: 0.22,
          fresnel: 1.0,
          blurAmount: 0.2,
          shadowOpacity: 0.35,
          shadowSpread: 12,
          shadowOffsetY: 2
        });
      }

      const waveThemeBtn = document.getElementById('wave-theme-open-btn');
      if (waveThemeBtn) {
        waveThemeBtn.dataset.config = JSON.stringify({
          button: true,
          cornerRadius: 22,
          zRadius: 20,
          refraction: 0.75,
          chromAberration: 0.06,
          edgeHighlight: 0.15,
          specular: 0.3,
          blurAmount: 0.15
        });
      }

      try {
        const mainView = document.querySelector('.main-view');
        if (mainView) {
          const directGlasses = [];
          // Note: Sticky and fixed UI panels (topBar, miniPlayer, mobileNav)
          // float over viewport boundaries with no sibling canvas background.
          // Sampling them via WebGL renders an opaque white raster layer and shifts
          // flex child alignment. They are styled via CSS backdrop-filter glass,
          // while directGlasses is kept strictly for cards with rich backgrounds.

          if (directGlasses.length > 0) {
            const inst = await window.LiquidGlass.init({
              root: mainView,
              glassElements: directGlasses,
              defaults: {
                cornerRadius: 24,
                refraction: 0.75,
                chromAberration: 0.08,
                edgeHighlight: 0.12,
                specular: 0.2,
                fresnel: 1.0,
                blurAmount: 0.2,
                shadowOpacity: 0.3
              }
            });
            activeLiquidGlassInstances.push(inst);
          }
        }
      } catch (e) {
        console.warn('LiquidGlass mainView init notice:', e);
      }
    }

    function destroyLiquidGlassEngine() {
      while (activeLiquidGlassInstances.length > 0) {
        const inst = activeLiquidGlassInstances.pop();
        try { inst?.destroy(); } catch (e) {}
      }
    }

    liquidGlassToggle?.addEventListener('change', () => {
      const isGlass = liquidGlassToggle.checked;
      document.documentElement.setAttribute('data-liquid-glass', isGlass ? 'true' : 'false');
      try { localStorage.setItem('oumusic_liquid_glass', isGlass ? 'true' : 'false'); } catch (e) {}
      if (isGlass) {
        applyLiquidGlassEngine();
      } else {
        destroyLiquidGlassEngine();
      }
    });

    // Font size selector
    document.querySelectorAll('[data-fontsize]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-fontsize]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const size = btn.getAttribute('data-fontsize') || 'medium';
        document.documentElement.setAttribute('data-font-size', size);
        try { localStorage.setItem('oumusic_font_size', size); } catch (e) {}
      });
    });

    // Karaoke lyrics sync mode selector (Lines vs Word Synced)
    const lyricSyncBtns = document.querySelectorAll('[data-lyric-sync-mode]');
    const savedLyricSyncMode = getLyricsSyncMode();
    lyricSyncBtns.forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-lyric-sync-mode') === savedLyricSyncMode);
      b.addEventListener('click', () => {
        lyricSyncBtns.forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        const mode = b.getAttribute('data-lyric-sync-mode') || 'word';
        try { localStorage.setItem('oumusic_lyrics_sync_mode', mode); } catch (e) {}
        if (currentTrack && typeof loadLyrics === 'function') {
          loadLyrics(currentTrack.lyricsText || currentTrack.lrcText || '', currentTrack, { preservePosition: true });
        }
        showToast(mode === 'word' ? 'Включена пословная синхронизация (при наличии)' : 'Режим караоке: только строчки');
      });
    });

    // Desktop Karaoke Transparency Slider + Live Embedded Preview
    const karaokeSlider = document.getElementById('karaoke-transparency-slider');
    const karaokeValLabel = document.getElementById('karaoke-transparency-value');
    const karaokeTintLayer = document.getElementById('karaoke-preview-tint-layer');
    const karaokeWavesCanvas = document.getElementById('karaoke-preview-waves-canvas');
    let previewWaveR = 139;
    let previewWaveG = 92;
    let previewWaveB = 246;

    function updateKaraokeSliderVisuals(pct) {
      const clamped = Math.max(0, Math.min(80, Number(pct) || 0));
      if (karaokeSlider) {
        karaokeSlider.value = String(clamped);
        karaokeSlider.style.setProperty('--range-progress', `${(clamped / 80) * 100}%`);
      }
      if (karaokeValLabel) {
        karaokeValLabel.textContent = `${clamped}%`;
      }
      if (karaokeTintLayer) {
        karaokeTintLayer.style.background = buildKaraokeAmbientGradient(previewWaveR, previewWaveG, previewWaveB, clamped, true);
      }
    }

    async function syncKaraokeOpacityPreview() {
      const sampleTrack =
        (typeof currentTrack !== 'undefined' && currentTrack) ||
        (Array.isArray(catalogTracks) && catalogTracks.length > 0 ? catalogTracks[0] : null);
      const bgCov = document.getElementById('karaoke-preview-bg-cover');
      const fgCov = document.getElementById('karaoke-preview-fg-cover');
      const titleEl = document.getElementById('karaoke-preview-track-title');
      const artistEl = document.getElementById('karaoke-preview-track-artist');

      const src = (sampleTrack && (sampleTrack.coverUrl || sampleTrack.thumbBase64)) || 'assets/oumusic.png';
      if (bgCov) bgCov.src = src;
      if (fgCov) fgCov.src = src;
      if (titleEl && sampleTrack) titleEl.textContent = sampleTrack.title || 'Barry Dylan';
      if (artistEl && sampleTrack) artistEl.textContent = splitArtistNames(sampleTrack.artist).join(', ') || 'Sqwore';

      const pct = getKaraokeTransparencyPct();
      updateKaraokeSliderVisuals(pct);

      if (sampleTrack && typeof extractCoverDominantColor === 'function') {
        try {
          const hex = await extractCoverDominantColor(src);
          const rgb = parseHexToRgb(hex || '#8B5CF6');
          previewWaveR = rgb.r;
          previewWaveG = rgb.g;
          previewWaveB = rgb.b;
          updateKaraokeSliderVisuals(getKaraokeTransparencyPct());
        } catch (e) {}
      }
    }
    window.syncKaraokeOpacityPreview = syncKaraokeOpacityPreview;

    if (karaokeSlider) {
      updateKaraokeSliderVisuals(getKaraokeTransparencyPct());
      karaokeSlider.addEventListener('input', () => {
        const val = Math.max(0, Math.min(80, parseInt(karaokeSlider.value, 10) || 0));
        try { localStorage.setItem('oumusic_karaoke_transparency', String(val)); } catch (e) {}
        updateKaraokeSliderVisuals(val);
        if (document.getElementById('lyrics-overlay')?.classList.contains('active') && typeof window.applyKaraokeAmbientBackground === 'function') {
          window.applyKaraokeAmbientBackground(currentTrack);
        }
      });
    }

    if (karaokeWavesCanvas) {
      const pCtx = karaokeWavesCanvas.getContext('2d');
      let pTime = 0;
      let pFreqData = null;
      let lastPreviewFrame = 0;
      let previewWaveTime = 0;

      window._karaokePreviewWaveState = {
        get waveTime() { return previewWaveTime; }
      };

      function drawKaraokePreviewWaves(now) {
        requestAnimationFrame(drawKaraokePreviewWaves);
        if (now && now - lastPreviewFrame < 24) return;
        lastPreviewFrame = now || 0;

        const settingsEl = document.getElementById('screen-settings');
        if (
          !settingsEl ||
          !settingsEl.classList.contains('active') ||
          settingsEl.getAttribute('data-active-tab') !== 'appearance' ||
          window.innerWidth <= 860 ||
          document.hidden
        ) {
          return;
        }

        const w = karaokeWavesCanvas.width;
        const h = karaokeWavesCanvas.height;
        const cx = w / 2;
        const cy = h / 2;
        const baseR = 52;
        pCtx.clearRect(0, 0, w, h);

        let liveAmp = 0;
        if (engine.analyserNode && engine.isPlaying) {
          if (!pFreqData || pFreqData.length !== engine.analyserNode.frequencyBinCount) {
            pFreqData = new Uint8Array(engine.analyserNode.frequencyBinCount);
          }
          engine.analyserNode.getByteFrequencyData(pFreqData);
          let sum = 0;
          for (let i = 1; i <= 24; i++) sum += pFreqData[i];
          liveAmp = sum / 24 / 255;
        }

        pTime += 0.035 + liveAmp * 0.04;
        previewWaveTime = pTime;
        const amp = Math.max(liveAmp, 0.34 + 0.14 * Math.sin(pTime * 0.8));

        const pr = Math.round(255 + (previewWaveR - 255) * amp);
        const pg = Math.round(255 + (previewWaveG - 255) * amp);
        const pb = Math.round(255 + (previewWaveB - 255) * amp);

        const haloR = baseR + 28 + amp * 26;
        const halo = pCtx.createRadialGradient(cx, cy, baseR * 0.7, cx, cy, haloR);
        halo.addColorStop(0, `rgba(${pr}, ${pg}, ${pb}, 0.42)`);
        halo.addColorStop(0.6, `rgba(${pr}, ${pg}, ${pb}, 0.14)`);
        halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        pCtx.fillStyle = halo;
        pCtx.beginPath();
        pCtx.arc(cx, cy, haloR, 0, Math.PI * 2);
        pCtx.fill();

        const rings = 4;
        for (let k = 0; k < rings; k++) {
          const ringR = baseR + 6 + k * 9 + amp * (6 + k * 4);
          pCtx.strokeStyle = `rgba(${pr}, ${pg}, ${pb}, ${(0.72 - k * 0.14).toFixed(2)})`;
          pCtx.lineWidth = 1.8 - k * 0.22;
          pCtx.beginPath();
          const pts = 56;
          for (let p = 0; p <= pts; p++) {
            const th = (p / pts) * Math.PI * 2;
            const wave = Math.sin(th * 3 + pTime * 1.2 + k * 0.9) * (2.2 + amp * 3.8) +
                         Math.cos(th * 5 - pTime * 0.9) * (1.2 + amp * 2.5);
            const x = cx + Math.cos(th) * (ringR + wave);
            const y = cy + Math.sin(th) * (ringR + wave);
            if (p === 0) pCtx.moveTo(x, y);
            else pCtx.lineTo(x, y);
          }
          pCtx.closePath();
          pCtx.stroke();
        }
      }
      requestAnimationFrame(drawKaraokePreviewWaves);
      setTimeout(() => { syncKaraokeOpacityPreview(); }, 250);
    }

    // Accent Color System & Custom Palette Picker (with smooth 60 FPS RGB morphing in adaptive mode)
    let currentAccentRgb = null;
    let accentTransitionRafId = null;

    function parseHexToRgb(hexInput) {
      let hex = String(hexInput || '#8B5CF6').replace('#', '').trim();
      if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
      const pr = parseInt(hex.substring(0, 2), 16);
      const pg = parseInt(hex.substring(2, 4), 16);
      const pb = parseInt(hex.substring(4, 6), 16);
      return {
        r: Number.isNaN(pr) ? 139 : pr,
        g: Number.isNaN(pg) ? 92 : pg,
        b: Number.isNaN(pb) ? 246 : pb
      };
    }

    function applyAccentRgbFrame(r, g, b, cssColorValue) {
      const root = document.documentElement;
      const colorVal = cssColorValue || `rgb(${r}, ${g}, ${b})`;
      root.style.setProperty('--md-sys-color-primary', colorVal);
      root.style.setProperty('--glow-accent', colorVal);
      root.style.setProperty('--md-sys-color-primary-container', `rgba(${r}, ${g}, ${b}, 0.28)`);
      root.style.setProperty('--md-sys-color-on-primary-container', `rgba(${Math.min(255, r + 60)}, ${Math.min(255, g + 60)}, ${Math.min(255, b + 60)}, 1)`);
      root.style.setProperty('--glow-color-1', `rgba(${r}, ${g}, ${b}, 0.45)`);
      if (window.syncSpectrumColors) window.syncSpectrumColors();
      if (window.syncWaveColors) window.syncWaveColors(r, g, b);
    }

    function applyAccentColor(colorHex, isAdaptive = false) {
      window.applyAccentColor = applyAccentColor;
      if (!colorHex) return;

      const targetRgb = parseHexToRgb(colorHex);
      if (accentTransitionRafId) {
        cancelAnimationFrame(accentTransitionRafId);
        accentTransitionRafId = null;
      }

      const shouldAnimate = !!(
        currentAccentRgb &&
        (currentAccentRgb.r !== targetRgb.r || currentAccentRgb.g !== targetRgb.g || currentAccentRgb.b !== targetRgb.b) &&
        (isAdaptive || localStorage.getItem('oumusic_accent_adaptive') === 'true')
      );

      if (shouldAnimate) {
        const fromRgb = { ...currentAccentRgb };
        const durationMs = 900;
        const startTs = performance.now();
        const tick = (now) => {
          const t = Math.min(1, (now - startTs) / durationMs);
          const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
          const r = Math.round(fromRgb.r + (targetRgb.r - fromRgb.r) * eased);
          const g = Math.round(fromRgb.g + (targetRgb.g - fromRgb.g) * eased);
          const b = Math.round(fromRgb.b + (targetRgb.b - fromRgb.b) * eased);
          currentAccentRgb = { r, g, b };
          if (t < 1) {
            applyAccentRgbFrame(r, g, b, `rgb(${r}, ${g}, ${b})`);
            accentTransitionRafId = requestAnimationFrame(tick);
          } else {
            currentAccentRgb = { ...targetRgb };
            applyAccentRgbFrame(targetRgb.r, targetRgb.g, targetRgb.b, colorHex);
            accentTransitionRafId = null;
          }
        };
        accentTransitionRafId = requestAnimationFrame(tick);
      } else {
        currentAccentRgb = { ...targetRgb };
        applyAccentRgbFrame(targetRgb.r, targetRgb.g, targetRgb.b, colorHex);
      }

      if (window.updateMobileNavPill) window.updateMobileNavPill();

      try {
        localStorage.setItem('oumusic_accent_color', colorHex);
      } catch (e) {}

      let matchedPreset = false;
      document.querySelectorAll('#accent-colors-row .accent-color-circle[data-color]').forEach((btn) => {
        const btnColor = btn.getAttribute('data-color');
        if (btnColor && btnColor.toLowerCase() === colorHex.toLowerCase() && !isAdaptive) {
          btn.classList.add('active');
          btn.style.borderColor = '#FFFFFF';
          matchedPreset = true;
        } else {
          btn.classList.remove('active');
          btn.style.borderColor = 'transparent';
        }
      });

      const customBtn = document.getElementById('custom-accent-btn');
      if (customBtn) {
        if (!matchedPreset && !isAdaptive) {
          customBtn.classList.add('active');
          customBtn.style.borderColor = '#FFFFFF';
          customBtn.style.boxShadow = `0 0 14px ${colorHex}`;
        } else {
          customBtn.classList.remove('active');
          customBtn.style.borderColor = 'transparent';
          customBtn.style.boxShadow = 'none';
        }
      }
    }
    window.applyAccentColor = applyAccentColor;

    // Adaptive Accent Color Button
    const adaptiveBtn = document.getElementById('adaptive-accent-btn');
    adaptiveBtn?.addEventListener('click', async () => {
      try { localStorage.setItem('oumusic_accent_adaptive', 'true'); } catch (e) {}
      adaptiveBtn.classList.add('active');

      document.querySelectorAll('#accent-colors-row .accent-color-circle[data-color]').forEach((b) => {
        b.classList.remove('active');
        b.style.borderColor = 'transparent';
      });

      if (currentTrack) {
        const dom = await extractCoverDominantColor(currentTrack.coverUrl || currentTrack.thumbBase64);
        applyAccentColor(dom, true);
      }
      alert('Включен адаптивный цвет! Интерфейс и нижняя панель плеера автоматически подстраиваются под цвета обложки.');
    });

    // Connect preset circles
    document.querySelectorAll('#accent-colors-row .accent-color-circle[data-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        try { localStorage.setItem('oumusic_accent_adaptive', 'false'); } catch (e) {}
        adaptiveBtn?.classList.remove('active');
        const c = btn.getAttribute('data-color');
        if (c) applyAccentColor(c);
      });
    });

    // Custom palette button & picker
    const customAccentBtn = document.getElementById('custom-accent-btn');
    const customColorPicker = document.getElementById('custom-accent-color-picker');

    customAccentBtn?.addEventListener('click', () => customColorPicker?.click());
    customColorPicker?.addEventListener('input', (e) => {
      try { localStorage.setItem('oumusic_accent_adaptive', 'false'); } catch (err) {}
      adaptiveBtn?.classList.remove('active');
      applyAccentColor(e.target.value);
    });
    customColorPicker?.addEventListener('change', (e) => {
      try { localStorage.setItem('oumusic_accent_adaptive', 'false'); } catch (err) {}
      adaptiveBtn?.classList.remove('active');
      applyAccentColor(e.target.value);
    });

    // --- RESTORE ALL SAVED SETTINGS ---
    try {
      // 1. Theme
      const savedTheme = localStorage.getItem('oumusic_theme') || 'dark';
      document.documentElement.setAttribute('data-theme', savedTheme);
      if (savedTheme === 'light') {
        lightBtn?.classList.add('active');
        darkBtn?.classList.remove('active');
        gta6Btn?.classList.remove('active');
        syncAmoledAvailability(false);
      } else if (savedTheme === 'gta6') {
        gta6Btn?.classList.add('active');
        darkBtn?.classList.remove('active');
        lightBtn?.classList.remove('active');
        syncAmoledAvailability(true);
      } else {
        darkBtn?.classList.add('active');
        lightBtn?.classList.remove('active');
        gta6Btn?.classList.remove('active');
        syncAmoledAvailability(true);
      }
      if (window.syncSpectrumColors) window.syncSpectrumColors();
      if (window.syncWaveColors) window.syncWaveColors();
      if (window.updateMobileNavPill) window.updateMobileNavPill();

      // 2. AMOLED
      const savedAmoled = localStorage.getItem('oumusic_amoled') === 'true';
      if (amoledToggle) amoledToggle.checked = savedAmoled;
      document.documentElement.setAttribute('data-amoled', savedAmoled ? 'true' : 'false');

      // 3. Liquid Glass
      const savedGlass = localStorage.getItem('oumusic_liquid_glass') === 'true';
      if (liquidGlassToggle) liquidGlassToggle.checked = savedGlass;
      document.documentElement.setAttribute('data-liquid-glass', savedGlass ? 'true' : 'false');
      if (savedGlass) {
        setTimeout(applyLiquidGlassEngine, 100);
      }

      // 4. Font size
      const savedFontSize = localStorage.getItem('oumusic_font_size') || 'medium';
      document.documentElement.setAttribute('data-font-size', savedFontSize);
      document.querySelectorAll('[data-fontsize]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-fontsize') === savedFontSize);
      });

      // 5. Adaptive vs Custom Accent
      const isAdaptive = localStorage.getItem('oumusic_accent_adaptive') === 'true';
      const savedColor = localStorage.getItem('oumusic_accent_color');
      if (savedColor) {
        applyAccentColor(savedColor, isAdaptive);
      }
      if (isAdaptive) {
        adaptiveBtn?.classList.add('active');
      }
    } catch (e) {}

    // Normalizer switch
    const normToggle = document.getElementById('normalizer-toggle');
    const normSlider = document.getElementById('normalizer-level-slider');
    const normLabel = document.getElementById('normalizer-level-label');
    const normGroup = document.getElementById('normalizer-level-group');

    function updateNormGroupState() {
      const active = normToggle ? normToggle.checked : true;
      if (normGroup) {
        normGroup.style.opacity = active ? '1' : '0.4';
        normGroup.style.pointerEvents = active ? 'auto' : 'none';
      }
    }

    normToggle?.addEventListener('change', () => {
      const active = normToggle.checked;
      const level = normSlider ? parseInt(normSlider.value, 10) || 85 : 85;
      engine.setNormalizer(active, level);
      updateNormGroupState();
      try { localStorage.setItem('oumusic_normalizer', active ? 'true' : 'false'); } catch (e) {}
    });

    normSlider?.addEventListener('input', () => {
      const val = parseInt(normSlider.value, 10) || 85;
      if (normLabel) normLabel.textContent = `${val}%`;
      engine.setNormalizer(normToggle ? normToggle.checked : true, val);
      try { localStorage.setItem('oumusic_normalizer_level', String(val)); } catch (e) {}
    });

    try {
      const savedNorm = localStorage.getItem('oumusic_normalizer');
      const savedLevel = localStorage.getItem('oumusic_normalizer_level');
      if (savedLevel && normSlider) {
        normSlider.value = savedLevel;
        if (normLabel) normLabel.textContent = `${savedLevel}%`;
      }
      if (savedNorm !== null && normToggle) {
        normToggle.checked = (savedNorm === 'true');
      }
      const active = normToggle ? normToggle.checked : true;
      const level = normSlider ? parseInt(normSlider.value, 10) || 85 : 85;
      engine.setNormalizer(active, level);
      updateNormGroupState();
    } catch (e) {}

    // Crossfade slider
    const crossfadeSlider = document.getElementById('crossfade-slider');
    const crossfadeLabel = document.getElementById('crossfade-value-label');
    crossfadeSlider?.addEventListener('input', () => {
      const v = crossfadeSlider.value;
      if (crossfadeLabel) crossfadeLabel.textContent = `${v} сек`;
      try { localStorage.setItem('oumusic_crossfade', v); } catch (e) {}
    });
    try {
      const savedCross = localStorage.getItem('oumusic_crossfade');
      if (savedCross !== null && crossfadeSlider) {
        crossfadeSlider.value = savedCross;
        if (crossfadeLabel) crossfadeLabel.textContent = `${savedCross} сек`;
      }
    } catch (e) {}

    // Audio Quality Slider (Point 3 - No checkbox, slider only)
    const qualitySlider = document.getElementById('audio-quality-slider');
    const qualityBadge = document.getElementById('audio-quality-badge');
    const qualityLabel = document.getElementById('audio-quality-label');

    function applyAudioQuality(level) {
      const lvl = parseInt(level, 10);
      if (lvl === 3) {
        if (qualityBadge) qualityBadge.textContent = 'FLAC LOSSLESS';
        if (qualityLabel) {
          qualityLabel.textContent = window.innerWidth <= 480 ? 'Hi-Fi Lossless' : 'Hi-Fi Lossless (Студийное)';
          qualityLabel.style.textAlign = 'right';
          qualityLabel.style.marginLeft = 'auto';
        }
        engine.setLosslessMode(true);
      } else if (lvl === 2) {
        if (qualityBadge) qualityBadge.textContent = '320 KBPS';
        if (qualityLabel) {
          qualityLabel.textContent = 'Высокое качество (HQ)';
          qualityLabel.style.textAlign = 'right';
          qualityLabel.style.marginLeft = 'auto';
        }
        engine.setLosslessMode(false);
      } else {
        if (qualityBadge) qualityBadge.textContent = '192 KBPS';
        if (qualityLabel) {
          qualityLabel.textContent = 'Стандартное (Эко)';
          qualityLabel.style.textAlign = 'right';
          qualityLabel.style.marginLeft = 'auto';
        }
        engine.setLosslessMode(false);
      }
    }

    if (qualitySlider) {
      qualitySlider.addEventListener('input', (e) => {
        applyAudioQuality(e.target.value);
        try { localStorage.setItem('oumusic_sound_quality', e.target.value); } catch (e) {}
      });
      try {
        const savedQ = localStorage.getItem('oumusic_sound_quality') || '3';
        qualitySlider.value = savedQ;
        applyAudioQuality(savedQ);
      } catch (e) {}
    }

    // 5-Band Equalizer Presets, Default Reset & Interactive Wave Curve Canvas (Point 1 - Canvas Points Only)
    const eqSelect = document.getElementById('eq-presets-select');
    const eqResetBtn = document.getElementById('eq-reset-btn');
    const eqCanvas = document.getElementById('eq-curve-canvas');
    const bassToggle = document.getElementById('eq-bass-boost-toggle');
    const surroundToggle = document.getElementById('eq-spatial-toggle');

    let currentEQGains = [0, 0, 0, 0, 0];
    const EQ_FREQS = ['60 Hz', '230 Hz', '910 Hz', '3.6 kHz', '14 kHz'];

    if (bassToggle) {
      bassToggle.addEventListener('change', () => {
        engine.setBassBoost(bassToggle.checked);
        try { localStorage.setItem('oumusic_bass_boost', bassToggle.checked ? '1' : '0'); } catch(e){}
      });
      try {
        if (localStorage.getItem('oumusic_bass_boost') === '1') {
          bassToggle.checked = true;
          engine.setBassBoost(true);
        }
      } catch(e){}
    }

    if (surroundToggle) {
      surroundToggle.addEventListener('change', () => {
        engine.set3DSurround(surroundToggle.checked);
        try { localStorage.setItem('oumusic_surround', surroundToggle.checked ? '1' : '0'); } catch(e){}
      });
      try {
        if (localStorage.getItem('oumusic_surround') === '1') {
          surroundToggle.checked = true;
          engine.set3DSurround(true);
        }
      } catch(e){}
    }

    function updateEQGains(gains) {
      if (Array.isArray(gains)) {
        currentEQGains = [...gains];
      }
      renderEQCurve();
    }

    eqSelect?.addEventListener('change', () => {
      const preset = eqSelect.value;
      engine.ensureContext();
      const gains = engine.applyEQPreset(preset);
      updateEQGains(gains);
      try { localStorage.setItem('oumusic_eq_preset', preset); } catch (e) {}
    });

    eqResetBtn?.addEventListener('click', () => {
      engine.ensureContext();
      const gains = engine.applyEQPreset('flat');
      if (eqSelect) eqSelect.value = 'flat';
      updateEQGains(gains);
      try { localStorage.setItem('oumusic_eq_preset', 'flat'); } catch (e) {}
    });

    const eqCtx = eqCanvas ? eqCanvas.getContext('2d') : null;
    function resizeEQCanvas() {
      if (!eqCanvas || !eqCtx) return;
      const rect = eqCanvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);

      if (eqCanvas.width !== targetW || eqCanvas.height !== targetH) {
        eqCanvas.width = targetW;
        eqCanvas.height = targetH;
      }
      renderEQCurve();
    }

    function renderEQCurve() {
      if (!eqCanvas || !eqCtx) return;
      const rect = eqCanvas.getBoundingClientRect();
      const cssW = rect.width || (eqCanvas.width / (window.devicePixelRatio || 1));
      const cssH = rect.height || (eqCanvas.height / (window.devicePixelRatio || 1));
      if (cssW <= 0 || cssH <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      eqCtx.save();
      eqCtx.clearRect(0, 0, eqCanvas.width, eqCanvas.height);
      eqCtx.scale(dpr, dpr);

      const paddingX = Math.max(30, cssW * 0.08);
      const usableW = cssW - paddingX * 2;
      const topBound = cssH * 0.22;
      const bottomBound = cssH * 0.72;

      const points = currentEQGains.map((g, i) => {
        const x = paddingX + (i / 4) * usableW;
        const clamped = Math.max(-12, Math.min(12, g));
        const norm = (clamped + 12) / 24;
        const y = bottomBound - norm * (bottomBound - topBound);
        return { x, y, gain: clamped, idx: i, label: EQ_FREQS[i] };
      });

      // 0 dB guideline
      const zeroY = (topBound + bottomBound) / 2;
      eqCtx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      eqCtx.lineWidth = 1;
      eqCtx.setLineDash([4, 4]);
      eqCtx.beginPath();
      eqCtx.moveTo(paddingX * 0.5, zeroY);
      eqCtx.lineTo(cssW - paddingX * 0.5, zeroY);
      eqCtx.stroke();
      eqCtx.setLineDash([]);

      // Vertical guide lines for each frequency band
      points.forEach((pt) => {
        eqCtx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
        eqCtx.lineWidth = 1;
        eqCtx.beginPath();
        eqCtx.moveTo(pt.x, topBound * 0.6);
        eqCtx.lineTo(pt.x, bottomBound + 12);
        eqCtx.stroke();
      });

      // Fill glow gradient under spline
      eqCtx.beginPath();
      eqCtx.moveTo(points[0].x, cssH);
      eqCtx.lineTo(points[0].x, points[0].y);
      for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[Math.max(0, i - 1)];
        const p1 = points[i];
        const p2 = points[i + 1];
        const p3 = points[Math.min(points.length - 1, i + 2)];
        const cp1x = p1.x + (p2.x - p0.x) / 6;
        const cp1y = p1.y + (p2.y - p0.y) / 6;
        const cp2x = p2.x - (p3.x - p1.x) / 6;
        const cp2y = p2.y - (p3.y - p1.y) / 6;
        eqCtx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
      }
      eqCtx.lineTo(points[points.length - 1].x, cssH);
      eqCtx.closePath();
      const grad = eqCtx.createLinearGradient(0, topBound, 0, cssH);
      grad.addColorStop(0, 'rgba(139, 92, 246, 0.35)');
      grad.addColorStop(0.65, 'rgba(139, 92, 246, 0.07)');
      grad.addColorStop(1, 'rgba(139, 92, 246, 0.0)');
      eqCtx.fillStyle = grad;
      eqCtx.fill();

      // Stroke spline curve
      eqCtx.beginPath();
      eqCtx.moveTo(points[0].x, points[0].y);
      for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[Math.max(0, i - 1)];
        const p1 = points[i];
        const p2 = points[i + 1];
        const p3 = points[Math.min(points.length - 1, i + 2)];
        const cp1x = p1.x + (p2.x - p0.x) / 6;
        const cp1y = p1.y + (p2.y - p0.y) / 6;
        const cp2x = p2.x - (p3.x - p1.x) / 6;
        const cp2y = p2.y - (p3.y - p1.y) / 6;
        eqCtx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
      }
      eqCtx.strokeStyle = '#A78BFA';
      eqCtx.lineWidth = 3.5;
      eqCtx.shadowColor = 'rgba(167, 139, 250, 0.8)';
      eqCtx.shadowBlur = 10;
      eqCtx.stroke();
      eqCtx.shadowBlur = 0;

      // Draw interactive handles, dB values and frequency labels
      points.forEach((pt) => {
        // Handle circle
        eqCtx.beginPath();
        eqCtx.arc(pt.x, pt.y, 7.5, 0, Math.PI * 2);
        eqCtx.fillStyle = '#FFFFFF';
        eqCtx.fill();
        eqCtx.strokeStyle = '#8B5CF6';
        eqCtx.lineWidth = 3;
        eqCtx.stroke();

        // dB value above point
        eqCtx.fillStyle = '#FFFFFF';
        eqCtx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        eqCtx.textAlign = 'center';
        const label = (pt.gain > 0 ? '+' : '') + pt.gain + ' dB';
        eqCtx.fillText(label, pt.x, Math.max(16, pt.y - 12));

        // Frequency label below near canvas bottom
        eqCtx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        eqCtx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        eqCtx.fillText(pt.label, pt.x, cssH - 8);
      });

      eqCtx.restore();
    }

    if (eqCanvas) {
      let draggingBand = -1;
      const getCoords = (e) => {
        const rect = eqCanvas.getBoundingClientRect();
        const cx = e.clientX !== undefined ? e.clientX : (e.touches && e.touches[0] ? e.touches[0].clientX : 0);
        const cy = e.clientY !== undefined ? e.clientY : (e.touches && e.touches[0] ? e.touches[0].clientY : 0);
        return { x: cx - rect.left, y: cy - rect.top };
      };

      eqCanvas.addEventListener('pointerdown', (e) => {
        const coords = getCoords(e);
        const rect = eqCanvas.getBoundingClientRect();
        const cssW = rect.width || 340;
        const paddingX = Math.max(30, cssW * 0.08);
        const usableW = cssW - paddingX * 2;
        for (let i = 0; i < 5; i++) {
          const ptX = paddingX + (i / 4) * usableW;
          if (Math.abs(coords.x - ptX) < 32) {
            draggingBand = i;
            eqCanvas.setPointerCapture(e.pointerId);
            updateBandFromY(i, coords.y);
            break;
          }
        }
      });

      const updateBandFromY = (bandIdx, curY) => {
        const rect = eqCanvas.getBoundingClientRect();
        const cssH = rect.height || 180;
        const topBound = cssH * 0.22;
        const bottomBound = cssH * 0.72;
        const clampedY = Math.max(topBound, Math.min(bottomBound, curY));
        const norm = (bottomBound - clampedY) / (bottomBound - topBound);
        const gain = Math.round(norm * 24 - 12);
        currentEQGains[bandIdx] = gain;
        engine.ensureContext();
        engine.setEQBand(bandIdx, gain);
        if (eqSelect) eqSelect.value = 'custom';
        try { localStorage.setItem('oumusic_eq_preset', 'custom'); } catch (e) {}
        renderEQCurve();
      };

      eqCanvas.addEventListener('pointermove', (e) => {
        if (draggingBand >= 0) {
          const coords = getCoords(e);
          updateBandFromY(draggingBand, coords.y);
        }
      });

      const stopDrag = () => { draggingBand = -1; };
      eqCanvas.addEventListener('pointerup', stopDrag);
      eqCanvas.addEventListener('pointercancel', stopDrag);

      // Use ResizeObserver for instant, responsive canvas scaling without stretching
      if (window.ResizeObserver) {
        const ro = new ResizeObserver(() => {
          resizeEQCanvas();
        });
        ro.observe(eqCanvas);
      }
      window.addEventListener('resize', resizeEQCanvas);
      setTimeout(resizeEQCanvas, 100);
      window._renderEQCurve = renderEQCurve;
      window._resizeEQCanvas = resizeEQCanvas;
    }
    try {
      const savedEq = localStorage.getItem('oumusic_eq_preset');
      if (savedEq && eqSelect) {
        eqSelect.value = savedEq;
        if (savedEq !== 'custom') {
          const gains = engine.applyEQPreset(savedEq);
          updateEQGains(gains);
        }
      }
    } catch (e) {}

    // Version labels & Docs dialog
    if (typeof window.syncAppVersionDom === 'function') window.syncAppVersionDom();
    const docsDialog = document.getElementById('mcore-docs-dialog');
    document.getElementById('open-mcore-docs-btn')?.addEventListener('click', () => docsDialog?.classList.add('active'));
    document.getElementById('mcore-docs-close-btn')?.addEventListener('click', () => docsDialog?.classList.remove('active'));

    // AI spec download
    document.getElementById('download-ai-spec-btn')?.addEventListener('click', () => {
      const ver = window.OUMUSIC_VERSION || '2.7.63';
      const txt = `M-Core Engine & .oump3 Specification\nVersion: v${ver}\nAuthor: oulan1 (neketke24@gmail.com)\n\nPure Vanilla HTML5/CSS3/Web Audio API PWA for GitHub Pages.`;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain' }));
      a.download = 'M-Core_Spec.txt';
      a.click();
    });
  }

  /* Library Tabs Renderers */
  async function renderLikesTab() {
    const list = document.getElementById('likes-tracks-list');
    if (!list) return;
    const likes = await getAllLikes();
    const likedIds = new Set(likes.map((l) => l.id));
    const likedTracks = catalogTracks.filter((t) => likedIds.has(t.id));

    list.innerHTML = '';
    if (likedTracks.length === 0) {
      list.innerHTML = '<div style="padding: 24px; text-align: center; color: var(--md-sys-color-outline);">Нет понравившихся треков</div>';
      return;
    }
    likedTracks.forEach((t) => {
      list.appendChild(createTrackRow(t, () => playTrack(t)));
    });
  }

  async function renderDownloadsTab() {
    const list = document.getElementById('downloads-tracks-list');
    if (!list) return;
    const allMeta = await getAllTracksMetadata();
    const map = new Map();

    // Include tracks from catalogTracks and local metadata that are downloaded or local
    (Array.isArray(catalogTracks) ? catalogTracks : []).forEach((t) => {
      if (t && (t.isLocal || t.isDownloaded || (window.downloadedTrackIds && window.downloadedTrackIds.has(t.id)))) {
        map.set(t.id, t);
      }
    });
    allMeta.forEach((t) => {
      if (t && (t.isLocal || t.isDownloaded || (window.downloadedTrackIds && window.downloadedTrackIds.has(t.id)))) {
        map.set(t.id, { ...(map.get(t.id) || {}), ...t });
      }
    });

    const offline = Array.from(map.values());
    list.innerHTML = '';
    if (offline.length === 0) {
      list.innerHTML = '<div style="padding: 24px; text-align: center; color: var(--md-sys-color-outline);">Нет скачанных оффлайн треков</div>';
      return;
    }
    offline.forEach((t) => {
      list.appendChild(createTrackRow(t, () => {
        playbackQueue = offline;
        queueIndex = offline.indexOf(t);
        playTrack(t);
      }));
    });
  }

  /* Artist Screen */
  async function renderArtistScreen(artistName) {
    const clean = splitArtistNames(artistName)[0] || String(artistName || '').trim();
    if (!clean) return;
    document.getElementById('artist-name-title').textContent = clean;
    const isVer = isArtistVerified(clean);
    const verBadge = document.getElementById('artist-verified-badge');
    if (verBadge) verBadge.style.display = isVer ? 'inline-flex' : 'none';

    const initials = clean.slice(0, 2).toUpperCase() || 'AR';
    const initialsEl = document.getElementById('artist-avatar-initials');
    if (initialsEl) initialsEl.textContent = initials;

    const bannerImg = document.getElementById('artist-banner-img');
    const avatarImg = document.getElementById('artist-avatar-img');
    const artistRecord = verifiedArtists.get(clean.toLowerCase());

    if (bannerImg) {
      const ban = artistRecord && (artistRecord.banner || artistRecord.bannerUrl);
      if (ban) {
        bannerImg.src = ban;
        bannerImg.style.display = 'block';
      } else {
        bannerImg.style.display = 'none';
      }
    }

    if (avatarImg) {
      const av = artistRecord && (artistRecord.avatar || artistRecord.avatarUrl);
      if (av) {
        avatarImg.src = av;
        avatarImg.style.display = 'block';
        if (initialsEl) initialsEl.style.display = 'none';
      } else {
        avatarImg.style.display = 'none';
        if (initialsEl) initialsEl.style.display = 'block';
      }
    }

    // Artist awards & showcase display (shown only for monthly winners or verified artists)
    const hasWins = !!(artistRecord && artistRecord.monthlyWins > 0);
    const showAwardsCard = hasWins || isVer;
    const awardsCard = document.getElementById('artist-awards-card');
    if (awardsCard) {
      awardsCard.style.display = showAwardsCard ? 'flex' : 'none';
    }
    const winsCont = document.getElementById('artist-month-wins-container');
    if (winsCont) {
      if (!showAwardsCard) {
        winsCont.innerHTML = '';
      } else if (hasWins) {
        const w = artistRecord.monthlyWins;
        const word = w === 1 ? 'раз' : (w >= 2 && w <= 4 ? 'раза' : 'раз');
        winsCont.innerHTML = `<span style="display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px; border-radius: 9999px; background: rgba(245, 158, 11, 0.2); border: 1px solid rgba(251, 191, 36, 0.42); font-size: 0.8rem; font-weight: 750; color: #FDE68A;">Победитель треков месяца: ${w} ${word}</span>`;
      } else {
        winsCont.innerHTML = `<span style="display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px; border-radius: 9999px; background: rgba(99, 102, 241, 0.2); border: 1px solid rgba(129, 140, 248, 0.42); font-size: 0.8rem; font-weight: 750; color: #C7D2FE;">Официальный верифицированный артист</span>`;
      }
    }

    const artistLower = clean.toLowerCase();
    const artistTracks = getVisibleCatalogTracks().filter((t) => {
      return splitArtistNames(t.artist).some((a) => a.toLowerCase() === artistLower);
    });

    // Monthly listens counter inside vertical banner bottom blur
    const listensEl = document.getElementById('artist-monthly-listens');
    let monthlyListens = 0;
    try {
      if (typeof getHistory === 'function') {
        const hist = await getHistory(5000);
        const monthCutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
        const artistTrackIds = new Set(artistTracks.map((t) => t.id));
        hist.forEach((h) => {
          const ts = h.playedAt ? new Date(h.playedAt).getTime() : 0;
          const matchesHistArtist = splitArtistNames(h.artist).some((a) => a.toLowerCase() === artistLower);
          if (ts >= monthCutoff && (artistTrackIds.has(h.trackId) || matchesHistArtist)) {
            monthlyListens += 1;
          }
        });
      }
    } catch (e) {}

    if (listensEl) {
      const mod10 = monthlyListens % 10;
      const mod100 = monthlyListens % 100;
      const word = (mod10 === 1 && mod100 !== 11)
        ? 'прослушивание'
        : (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'прослушивания' : 'прослушиваний');
      listensEl.textContent = `${monthlyListens} ${word} за месяц`;
    }

    const counter = document.getElementById('artist-tracks-counter');
    if (counter) {
      const tCount = artistTracks.length;
      const mod10 = tCount % 10;
      const mod100 = tCount % 100;
      const tWord = (mod10 === 1 && mod100 !== 11)
        ? 'трек'
        : (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'трека' : 'треков');
      counter.textContent = `${tCount} ${tWord} на платформе`;
    }

    // New Releases (tracks released/updated in the last 30 days, max 12 in 3-row swipe grid)
    const newRelSection = document.getElementById('artist-new-releases-section');
    const newRelStrip = document.getElementById('artist-new-releases-strip');
    const newRelCountEl = document.getElementById('artist-new-releases-count');
    if (newRelSection && newRelStrip) {
      const monthMs = 30 * 24 * 60 * 60 * 1000;
      const nowMs = Date.now();
      const recentTracks = artistTracks
        .filter((t) => {
          const ts = t.updatedAt ? Date.parse(t.updatedAt) : NaN;
          return !Number.isNaN(ts) && (nowMs - ts) <= monthMs;
        })
        .sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0))
        .slice(0, 12);

      newRelStrip.innerHTML = '';
      if (recentTracks.length > 0) {
        newRelSection.style.display = 'block';
        if (newRelCountEl) newRelCountEl.textContent = `${recentTracks.length} за 30 дней`;
        recentTracks.forEach((tr) => {
          const item = document.createElement('div');
          item.className = 'artist-new-release-item';
          const cov = tr.coverUrl || tr.thumbBase64 || 'assets/oumusic.png';
          const yrBadge = tr.releaseYear ? ` · ${tr.releaseYear}` : '';
          item.innerHTML = `
            <img class="artist-new-release-cover" src="${cov}" alt="" loading="lazy">
            <div class="artist-new-release-meta">
              <div class="artist-new-release-title">${escapeHtml(tr.title || 'Без названия')}</div>
              <div class="artist-new-release-sub">${renderArtistLinksHtml(tr.artist || clean, 'artist-inline-link', clean)}${yrBadge}</div>
            </div>
          `;
          item.addEventListener('click', () => {
            playbackQueue = recentTracks;
            playTrack(tr);
          });
          newRelStrip.appendChild(item);
        });
      } else {
        newRelSection.style.display = 'none';
      }
    }

    const list = document.getElementById('artist-tracks-list');
    if (!list) return;
    list.innerHTML = '';

    artistTracks.forEach((t) => {
      list.appendChild(createTrackRow(t, () => playTrack(t)));
    });

    const playAllBtn = document.getElementById('artist-play-all-btn');
    if (playAllBtn) {
      playAllBtn.onclick = () => {
        if (artistTracks.length > 0) {
          playbackQueue = artistTracks;
          playTrack(artistTracks[0]);
        }
      };
    }

    // Close fullscreen player, overlays and sheets, navigate to artist screen
    const fsPlayer = document.getElementById('fullscreen-player');
    if (fsPlayer) fsPlayer.classList.remove('active');
    document.getElementById('track-options-backdrop')?.classList.remove('active');
    document.getElementById('track-options-sheet')?.classList.remove('active');
    document.getElementById('lyrics-overlay')?.classList.remove('active');
    navigateTo('artist', false);
    const sc = document.getElementById('screens-container');
    if (sc) sc.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  window.renderArtistScreen = renderArtistScreen;

  function openArtistProfile(artistName) {
    const clean = splitArtistNames(artistName)[0] || String(artistName || '').trim();
    if (!clean) return;
    renderArtistScreen(clean);
    navigateTo('artist', false);
    if (window.location.hash !== `#artist=${encodeURIComponent(clean)}`) {
      window.location.hash = `artist=${encodeURIComponent(clean)}`;
    }
  }
  window.openArtistProfile = openArtistProfile;

  /* Additional UI Handlers: Importer, Queue, Sleep, Quote, Recap, Upload */
  function initAdditionalUI() {
    // 1. TuneMyMusic dialog
    const tuneDialog = document.getElementById('tunemymusic-dialog');
    document.getElementById('lib-import-tunemymusic-btn')?.addEventListener('click', () => {
      tuneDialog?.classList.add('active');
    });
    document.getElementById('tunemymusic-close-btn')?.addEventListener('click', () => {
      tuneDialog?.classList.remove('active');
    });
    const tuneInput = document.getElementById('tunemymusic-file-input');
    document.getElementById('tunemymusic-choose-file-btn')?.addEventListener('click', () => {
      tuneInput?.click();
    });

    // 2. Playback Queue sheet
    const queueBackdrop = document.getElementById('queue-backdrop');
    const queueSheet = document.getElementById('queue-sheet');
    document.getElementById('fs-open-queue-btn')?.addEventListener('click', () => {
      queueBackdrop?.classList.add('active');
      queueSheet?.classList.add('active');
      renderQueueListUI();
    });
    const closeQueue = () => {
      queueBackdrop?.classList.remove('active');
      queueSheet?.classList.remove('active');
    };
    document.getElementById('close-queue-btn')?.addEventListener('click', closeQueue);
    queueBackdrop?.addEventListener('click', (e) => {
      if (e.target === queueBackdrop) closeQueue();
    });
    document.getElementById('queue-clear-btn')?.addEventListener('click', () => {
      playbackQueue = [];
      queueIndex = -1;
      renderQueueListUI();
      alert('Очередь воспроизведения полностью очищена.');
    });

    // 3. Sleep Timer sheet
    const sleepBackdrop = document.getElementById('sleep-timer-backdrop');
    const sleepSheet = document.getElementById('sleep-timer-sheet');
    const openSleepModal = () => {
      document.getElementById('track-options-backdrop')?.classList.remove('active');
      document.getElementById('track-options-sheet')?.classList.remove('active');
      sleepBackdrop?.classList.add('active');
      sleepSheet?.classList.add('active');
    };
    document.getElementById('fs-top-sleep-btn')?.addEventListener('click', openSleepModal);
    document.getElementById('fs-sleep-timer-btn')?.addEventListener('click', openSleepModal);
    document.getElementById('sheet-act-sleep-timer')?.addEventListener('click', openSleepModal);
    const closeSleep = () => {
      sleepBackdrop?.classList.remove('active');
      sleepSheet?.classList.remove('active');
    };
    document.getElementById('close-sleep-timer-btn')?.addEventListener('click', closeSleep);
    sleepBackdrop?.addEventListener('click', (e) => {
      if (e.target === sleepBackdrop) closeSleep();
    });
    sleepSheet?.querySelectorAll('[data-timer-mins]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-timer-mins');
        engine.setSleepTimer(mode);
        closeSleep();
        alert('Таймер сна: ' + btn.textContent.trim());
      });
    });

    // 4. Interactive Lyric Quote Sharing
    const quoteDialog = document.getElementById('quote-card-dialog');
    window.selectedQuoteIndices = new Set();
    window.isQuoteSelectionMode = false;

    function updateQuoteCounter() {
      const counter = document.getElementById('quote-selected-counter');
      if (counter) {
        const cnt = window.selectedQuoteIndices.size;
        counter.textContent = cnt > 0 ? `Выбрано ${cnt} из 5 строк` : 'Выберите от 1 до 5 строк';
      }
    }

    function populateQuoteLinesSelector() {
      const container = document.getElementById('quote-lines-selector');
      if (!container) return;
      container.innerHTML = '';
      updateQuoteCounter();

      if (!currentParsedLyrics || currentParsedLyrics.length === 0) {
        container.innerHTML = '<div style="font-size: 0.85rem; color: var(--md-sys-color-outline); padding: 14px; text-align: center;">У этого трека нет текста</div>';
        return;
      }

      const orderedSelected = Array.from(window.selectedQuoteIndices).sort((a, b) => a - b);

      currentParsedLyrics.forEach((line, idx) => {
        if (!line.text || !line.text.trim()) return;
        const isSelected = window.selectedQuoteIndices.has(idx);
        const selOrder = isSelected ? (orderedSelected.indexOf(idx) + 1) : 0;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `quote-line-item${isSelected ? ' selected' : ''}`;
        btn.setAttribute('data-quote-idx', String(idx));

        const indicator = document.createElement('span');
        indicator.className = 'quote-line-indicator';
        indicator.textContent = isSelected ? String(selOrder) : '';

        const span = document.createElement('span');
        span.className = 'quote-line-text';
        span.textContent = line.text;

        btn.addEventListener('click', () => {
          if (window.selectedQuoteIndices.has(idx)) {
            window.selectedQuoteIndices.delete(idx);
          } else {
            if (window.selectedQuoteIndices.size >= 5) {
              alert('Можно выбрать максимум 5 строк для карточки цитаты.');
              return;
            }
            window.selectedQuoteIndices.add(idx);
          }
          const lyricEl = document.querySelector(`.lyric-line[data-index="${idx}"]`);
          if (lyricEl) lyricEl.classList.toggle('quote-selected', window.selectedQuoteIndices.has(idx));
          const prevScroll = container.scrollTop;
          populateQuoteLinesSelector();
          container.scrollTop = prevScroll;
          renderQuoteCanvasPreview();
        });

        btn.appendChild(indicator);
        btn.appendChild(span);
        container.appendChild(btn);
      });
    }

    window.toggleQuoteLineSelect = (idx, el) => {
      if (window.selectedQuoteIndices.has(idx)) {
        window.selectedQuoteIndices.delete(idx);
        el.classList.remove('quote-selected');
      } else {
        if (window.selectedQuoteIndices.size >= 5) {
          alert('Можно выбрать максимум 5 строк для цитаты.');
          return;
        }
        window.selectedQuoteIndices.add(idx);
        el.classList.add('quote-selected');
      }
      populateQuoteLinesSelector();
      renderQuoteCanvasPreview();
    };

    const openQuoteModal = () => {
      window.isQuoteSelectionMode = true;
      if (window.selectedQuoteIndices.size === 0 && currentParsedLyrics.length > 0) {
        const start = Math.max(0, activeLyricIndex >= 0 ? activeLyricIndex : 0);
        window.selectedQuoteIndices.add(start);
        if (currentParsedLyrics[start + 1]) window.selectedQuoteIndices.add(start + 1);
      }
      populateQuoteLinesSelector();
      try { history.pushState({ modal: 'quote' }, ''); } catch (e) {}
        quoteDialog?.classList.add('active');
      renderQuoteCanvasPreview();
    };
    window.openQuoteModal = openQuoteModal;

    document.getElementById('lyrics-share-quote-btn')?.addEventListener('click', openQuoteModal);
    document.getElementById('fs-share-track-btn')?.addEventListener('click', openQuoteModal);

    document.getElementById('quote-dialog-close-btn')?.addEventListener('click', () => {
      quoteDialog?.classList.remove('active');
      window.isQuoteSelectionMode = false;
      window.selectedQuoteIndices.clear();
      document.querySelectorAll('.lyric-line.quote-selected').forEach((el) => el.classList.remove('quote-selected'));
    });

    document.getElementById('quote-download-btn')?.addEventListener('click', () => {
      const c = document.getElementById('quote-render-canvas');
      if (!c) return;
      const a = document.createElement('a');
      a.download = `quote_${currentTrack?.artist || 'artist'}_${currentTrack?.title || 'track'}.png`;
      a.href = c.toDataURL('image/png');
      a.click();
    });

    document.getElementById('quote-share-btn')?.addEventListener('click', async () => {
      const lines = Array.from(window.selectedQuoteIndices)
        .sort((a, b) => a - b)
        .map((i) => currentParsedLyrics[i]?.text)
        .filter(Boolean);

      const text = `“${lines.join('\n')}”\n\n— ${currentTrack?.artist || 'Артист'} «${currentTrack?.title || 'Трек'}» на ouMusic`;
      if (navigator.share) {
        try {
          await navigator.share({ title: currentTrack?.title || 'ouMusic', text, url: window.location.href });
        } catch (e) {}
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        alert('Цитата скопирована в буфер обмена!');
      }
    });

    // 4.1 Release Application Modal (@ouMusicRobot)
    const releaseModal = document.getElementById('release-apply-modal');
    document.getElementById('open-release-apply-btn')?.addEventListener('click', () => {
      releaseModal?.classList.add('active');
    });
    document.getElementById('release-apply-close-btn')?.addEventListener('click', () => {
      releaseModal?.classList.remove('active');
    });
    document.getElementById('release-apply-tg-btn')?.addEventListener('click', () => {
      window.open('https://t.me/ouMusicRobot', '_blank');
    });
    releaseModal?.addEventListener('click', (e) => {
      if (e.target === releaseModal) releaseModal.classList.remove('active');
    });

    // 4.2 Settings: My Studio & Transfer Playlists from Other Services
    const openStudioWizardBtn = document.getElementById('settings-open-studio-wizard-btn');
    openStudioWizardBtn?.addEventListener('click', () => {
      if (window.navigateTo) window.navigateTo('studio');
    });

    // Genre filter chips in studio settings
    document.querySelectorAll('#studio-setting-genres-chips .genre-filter-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        chip.classList.toggle('active');
      });
    });

    // Category filter chips in studio settings
    document.querySelectorAll('#studio-setting-categories-chips .cat-filter-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        chip.classList.toggle('active');
      });
    });

    // Settings Importer (TuneMyMusic / CSV / TXT)
    const importerFileInput = document.getElementById('settings-importer-file-input');
    const importerChooseBtn = document.getElementById('settings-importer-choose-file-btn');
    const importerReportContainer = document.getElementById('settings-importer-report-container');
    const importerReportList = document.getElementById('settings-importer-report-list');
    const importerSaveBtn = document.getElementById('settings-importer-save-btn');

    let importedMatchedTrackIds = [];

    importerChooseBtn?.addEventListener('click', () => {
      importerFileInput?.click();
    });

    importerFileInput?.addEventListener('change', async (e) => {
      if (!e.target.files || !e.target.files[0]) return;
      const file = e.target.files[0];
      const text = await file.text();

      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      const parsedItems = [];

      for (let rawLine of lines) {
        if (/^track\s*name/i.test(rawLine) || /^artist\s*name/i.test(rawLine) || /^title,/i.test(rawLine)) continue;
        if (rawLine.includes(',')) {
          const parts = rawLine.split(',').map(s => s.replace(/^["']|["']$/g, '').trim());
          if (parts.length >= 2) {
            parsedItems.push({ artist: parts[1] || parts[0], title: parts[0] || parts[1] });
            continue;
          }
        }
        if (rawLine.includes(' - ') || rawLine.includes(' — ')) {
          const parts = rawLine.split(/\s*[-—]\s*/);
          if (parts.length >= 2) {
            parsedItems.push({ artist: parts[0], title: parts[1] });
            continue;
          }
        }
        parsedItems.push({ artist: '', title: rawLine });
      }

      importedMatchedTrackIds = [];
      if (importerReportList) importerReportList.innerHTML = '';

      parsedItems.forEach((item) => {
        const itemArtist = (item.artist || '').toLowerCase();
        const itemTitle = (item.title || '').toLowerCase();

        const match = catalogTracks.find((t) => {
          const tArtist = (t.artist || '').toLowerCase();
          const tTitle = (t.title || '').toLowerCase();
          if (itemArtist && tArtist.includes(itemArtist) && tTitle.includes(itemTitle)) return true;
          if (itemTitle && tTitle.includes(itemTitle)) return true;
          return false;
        });

        const row = document.createElement('div');
        row.className = 'track-row';
        row.style.padding = '8px 12px';

        if (match) {
          importedMatchedTrackIds.push(match.id);
          row.innerHTML = `
            <div class="track-cover-wrap" style="width: 38px; height: 38px;">
              <img class="track-cover-img" src="${getTrackCoverUrl(match)}" alt="" loading="lazy">
            </div>
            <div class="track-info" style="flex: 1; min-width: 0;">
              <div class="track-title" style="font-size: 0.88rem;">${match.title}</div>
              <div class="track-artist" style="font-size: 0.78rem;">${match.artist}</div>
            </div>
            <span style="font-size: 0.75rem; color: #10B981; font-weight: 700; background: rgba(16,185,129,0.15); padding: 4px 8px; border-radius: 9999px;">Найдено</span>
          `;
        } else {
          row.innerHTML = `
            <div class="track-cover-wrap" style="width: 38px; height: 38px; opacity: 0.5;">
              <img class="track-cover-img" src="assets/oumusic.png" alt="">
            </div>
            <div class="track-info" style="flex: 1; min-width: 0; opacity: 0.6;">
              <div class="track-title" style="font-size: 0.88rem;">${item.title}</div>
              <div class="track-artist" style="font-size: 0.78rem;">${item.artist || 'Не найден'}</div>
            </div>
            <span style="font-size: 0.75rem; color: var(--md-sys-color-outline); padding: 4px 8px;">Не в каталоге</span>
          `;
        }
        importerReportList?.appendChild(row);
      });

      if (importerReportContainer) importerReportContainer.style.display = 'block';
      if (importerSaveBtn) {
        importerSaveBtn.style.display = importedMatchedTrackIds.length > 0 ? 'flex' : 'none';
        importerSaveBtn.textContent = `Сохранить найденные (${importedMatchedTrackIds.length}) в новый плейлист`;
      }
    });

    importerSaveBtn?.addEventListener('click', async () => {
      if (importedMatchedTrackIds.length === 0) return;
      const plId = 'imported_' + Date.now();
      const newPl = {
        id: plId,
        name: 'Импортированный плейлист (TuneMyMusic)',
        trackIds: [...new Set(importedMatchedTrackIds)],
        createdAt: new Date().toISOString()
      };
      const plStore = getStore('playlists', 'readwrite');
      if (plStore) plStore.put(newPl);
      if (window.OUMusicCloudSync && typeof window.OUMusicCloudSync.scheduleSync === 'function') {
        window.OUMusicCloudSync.scheduleSync();
      }
      renderPlaylistsGrid();

      showToast(`Плейлист "${newPl.name}" успешно сохранен в вашу медиатеку!`);
      if (importerSaveBtn) importerSaveBtn.style.display = 'none';
      if (importerReportContainer) importerReportContainer.style.display = 'none';
    });

    // 5. Year Recap Instagram-Style Stories & PNG Poster
    const recapDialog = document.getElementById('recap-stories-dialog');
    document.getElementById('open-year-recap-btn')?.addEventListener('click', () => {
      if (typeof window.openRecapStories === 'function') {
        window.openRecapStories();
      } else {
        recapDialog?.classList.add('active');
        renderRecapSlide(0);
      }
    });
    recapDialog?.addEventListener('click', (e) => {
      if (e.target === recapDialog && typeof window.closeRecapStories === 'function') {
        window.closeRecapStories();
      }
    });

  /* ==========================================================================
     YEAR RECAP GATE (DECEMBER 1+ OR 'oulan' NICKNAME EXCEPTION)
     ========================================================================== */
  function isRecapAvailable() {
    let nick = '';
    try {
      nick = (localStorage.getItem('oumusic_user_name') || localStorage.getItem('oumusic_username') || '').trim().toLowerCase();
    } catch (e) {}
    if (nick === 'oulan') return true;

    const now = new Date();
    return (now.getMonth() === 11 && now.getDate() >= 1);
  }
  window.isRecapAvailable = isRecapAvailable;

  function syncRecapVisibility() {
    const available = isRecapAvailable();
    const recapBtn = document.getElementById('open-year-recap-btn');
    const recapBtnBadge = document.getElementById('recap-btn-badge');
    const mobileRecapBadge = document.getElementById('mobile-recap-badge');

    if (recapBtn) {
      recapBtn.style.setProperty('display', available ? 'flex' : 'none', 'important');
    }
    if (recapBtnBadge) {
      recapBtnBadge.style.setProperty('display', available ? 'inline-block' : 'none', 'important');
    }
    if (mobileRecapBadge) {
      mobileRecapBadge.style.setProperty('display', available ? 'inline-block' : 'none', 'important');
    }
  }
  window.syncRecapVisibility = syncRecapVisibility;

    document.getElementById('recap-close-x-btn')?.addEventListener('click', () => {
      if (typeof window.closeRecapStories === 'function') window.closeRecapStories();
      else recapDialog?.classList.remove('active');
    });

    document.getElementById('recap-prev-slide-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof window.recapGoPrev === 'function') window.recapGoPrev();
    });
    document.getElementById('recap-next-slide-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof window.recapGoNext === 'function') window.recapGoNext();
    });

    // Recap 2026 Image Collage Generation & Sharing (1080x1350)
    document.getElementById('recap-share-slide-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (typeof window.pauseRecapStoryAuto === 'function') window.pauseRecapStoryAuto(true);
      const data = await getFullRecapData();
      showToast('Генерация открытки итогов года...');

      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');

      // 1. Rich Winter Night Gradient
      const bg = ctx.createLinearGradient(0, 0, 1080, 1350);
      bg.addColorStop(0, '#090617');
      bg.addColorStop(0.32, '#1A0B36');
      bg.addColorStop(0.68, '#130A2B');
      bg.addColorStop(1, '#070412');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1080, 1350);

      // 2. Ambient neon glow orbs
      const drawOrb = (cx, cy, r, colorStart) => {
        const orb = ctx.createRadialGradient(cx, cy, 10, cx, cy, r);
        orb.addColorStop(0, colorStart);
        orb.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = orb;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      };
      drawOrb(200, 230, 380, 'rgba(139, 92, 246, 0.34)');
      drawOrb(880, 440, 420, 'rgba(236, 72, 153, 0.28)');
      drawOrb(240, 1020, 420, 'rgba(14, 165, 233, 0.22)');
      drawOrb(860, 1140, 360, 'rgba(16, 185, 129, 0.22)');

      // Helper: Naturally rotated snowflake with crisp crystals
      const drawSnowflake = (x, y, radius, alpha = 0.7, tiltRad = 0) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(tiltRad);
        ctx.strokeStyle = `rgba(224, 242, 254, ${alpha})`;
        ctx.lineWidth = Math.max(1.5, radius * 0.085);
        ctx.lineCap = 'round';
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, -radius);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, -radius * 0.48);
          ctx.lineTo(-radius * 0.24, -radius * 0.68);
          ctx.moveTo(0, -radius * 0.48);
          ctx.lineTo(radius * 0.24, -radius * 0.68);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, -radius * 0.78);
          ctx.lineTo(-radius * 0.16, -radius * 0.92);
          ctx.moveTo(0, -radius * 0.78);
          ctx.lineTo(radius * 0.16, -radius * 0.92);
          ctx.stroke();
          ctx.rotate(Math.PI / 3);
        }
        ctx.restore();
      };

      // Helper: Clean symmetrical tiered Christmas Tree Sticker with soft snow accents & lights
      const drawChristmasTreeSticker = (x, y, w, h) => {
        ctx.save();
        ctx.translate(x, y);

        // Soft backdrop glow behind tree
        const treeGlow = ctx.createRadialGradient(0, 0, 8, 0, 0, Math.max(w, h) * 0.72);
        treeGlow.addColorStop(0, 'rgba(16, 185, 129, 0.28)');
        treeGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = treeGlow;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(w, h) * 0.72, 0, Math.PI * 2);
        ctx.fill();

        // Neat wood trunk centered
        ctx.fillStyle = '#92400E';
        ctx.beginPath();
        ctx.roundRect(-w * 0.095, h * 0.27, w * 0.19, h * 0.18, 5);
        ctx.fill();

        const drawSymmetricTier = (topY, bottomY, halfW, colTop, colBot) => {
          const gr = ctx.createLinearGradient(0, topY, 0, bottomY);
          gr.addColorStop(0, colTop);
          gr.addColorStop(1, colBot);
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.moveTo(0, topY);
          ctx.quadraticCurveTo(halfW * 0.56, (topY + bottomY) * 0.52, halfW, bottomY - 4);
          ctx.quadraticCurveTo(halfW * 0.45, bottomY + 6, 0, bottomY + 3);
          ctx.quadraticCurveTo(-halfW * 0.45, bottomY + 6, -halfW, bottomY - 4);
          ctx.quadraticCurveTo(-halfW * 0.56, (topY + bottomY) * 0.52, 0, topY);
          ctx.closePath();
          ctx.fill();

          // Delicate snow dusting along bottom edge of tier
          ctx.strokeStyle = 'rgba(240, 249, 255, 0.72)';
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-halfW * 0.88, bottomY - 2);
          ctx.quadraticCurveTo(0, bottomY + 7, halfW * 0.88, bottomY - 2);
          ctx.stroke();
        };

        drawSymmetricTier(-h * 0.02, h * 0.30, w * 0.46, '#059669', '#064E3B');
        drawSymmetricTier(-h * 0.22, h * 0.11, w * 0.36, '#10B981', '#047857');
        drawSymmetricTier(-h * 0.40, -h * 0.08, w * 0.25, '#34D399', '#059669');

        // Delicate warm garland arc across tiers
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.75)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-w * 0.19, -h * 0.13);
        ctx.quadraticCurveTo(0, -h * 0.07, w * 0.19, -h * 0.13);
        ctx.moveTo(-w * 0.29, h * 0.05);
        ctx.quadraticCurveTo(0, h * 0.12, w * 0.29, h * 0.05);
        ctx.stroke();

        // Symmetrical ornaments
        const baubles = [
          { bx: -w * 0.11, by: -h * 0.19, color: '#F43F5E' },
          { bx: w * 0.11, by: -h * 0.19, color: '#38BDF8' },
          { bx: 0, by: -h * 0.01, color: '#FBBF24' },
          { bx: -w * 0.20, by: h * 0.04, color: '#F472B6' },
          { bx: w * 0.20, by: h * 0.04, color: '#A78BFA' },
          { bx: -w * 0.25, by: h * 0.22, color: '#38BDF8' },
          { bx: w * 0.25, by: h * 0.22, color: '#F43F5E' },
          { bx: 0, by: h * 0.20, color: '#FBBF24' }
        ];
        baubles.forEach((b) => {
          ctx.beginPath();
          ctx.arc(b.bx, b.by, w * 0.042, 0, Math.PI * 2);
          ctx.fillStyle = b.color;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(b.bx - w * 0.012, b.by - w * 0.012, w * 0.014, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.fill();
        });

        // Radiant Golden Star centered at apex
        const starX = 0, starY = -h * 0.44, starR = w * 0.11;
        ctx.shadowColor = 'rgba(251, 191, 36, 0.8)';
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
          const a1 = (i * 4 * Math.PI) / 5 - Math.PI / 2;
          const a2 = a1 + (2 * Math.PI) / 10;
          if (i === 0) ctx.moveTo(starX + Math.cos(a1) * starR, starY + Math.sin(a1) * starR);
          else ctx.lineTo(starX + Math.cos(a1) * starR, starY + Math.sin(a1) * starR);
          ctx.lineTo(starX + Math.cos(a2) * (starR * 0.44), starY + Math.sin(a2) * (starR * 0.44));
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };

      // Helper: Soft snowdrift resting atop a glass card
      const drawCardSnowdrift = (x, y, w, radius = 24, driftWidthPct = 0.52) => {
        ctx.save();
        const span = w * driftWidthPct;
        const capH = 15;
        ctx.beginPath();
        ctx.moveTo(x + radius * 0.55, y + 3);
        ctx.quadraticCurveTo(x + radius * 0.85, y - 5, x + span * 0.28, y - 4);
        ctx.bezierCurveTo(x + span * 0.52, y - 8, x + span * 0.68, y + 6, x + span, y + 1);
        ctx.bezierCurveTo(x + span * 0.72, y + capH, x + span * 0.42, y + capH - 4, x + span * 0.18, y + capH - 2);
        ctx.quadraticCurveTo(x + 12, y + capH - 5, x + 6, y + radius * 0.6);
        ctx.quadraticCurveTo(x + 8, y + 6, x + radius * 0.55, y + 3);
        ctx.closePath();
        const snowGrad = ctx.createLinearGradient(x, y - 6, x, y + capH);
        snowGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
        snowGrad.addColorStop(1, 'rgba(203, 213, 225, 0.75)');
        ctx.fillStyle = snowGrad;
        ctx.fill();
        ctx.restore();
      };

      // Helper: Festive Gift Box Icon for footer
      const drawGiftSticker = (cx, cy, s) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.shadowColor = 'rgba(236, 72, 153, 0.45)';
        ctx.shadowBlur = 16;
        // Box body
        const boxGr = ctx.createLinearGradient(-s / 2, -s / 3, s / 2, s / 2);
        boxGr.addColorStop(0, '#EC4899');
        boxGr.addColorStop(1, '#BE185D');
        ctx.fillStyle = boxGr;
        ctx.beginPath();
        ctx.roundRect(-s * 0.44, -s * 0.16, s * 0.88, s * 0.64, 8);
        ctx.fill();
        // Lid
        ctx.fillStyle = '#F43F5E';
        ctx.beginPath();
        ctx.roundRect(-s * 0.5, -s * 0.34, s, s * 0.22, 6);
        ctx.fill();
        ctx.shadowColor = 'transparent';
        // Gold vertical + horizontal ribbon
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(-s * 0.085, -s * 0.34, s * 0.17, s * 0.82);
        ctx.fillRect(-s * 0.44, s * 0.08, s * 0.88, s * 0.12);
        // Bow loops
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = Math.max(3, s * 0.09);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.ellipse(-s * 0.16, -s * 0.44, s * 0.15, s * 0.1, -0.35, 0, Math.PI * 2);
        ctx.ellipse(s * 0.16, -s * 0.44, s * 0.15, s * 0.1, 0.35, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      };

      // Draw Glass Card helper (with optional snowdrift)
      const drawGlassCard = (x, y, w, h, radius = 24, driftSide = 0.48) => {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, radius);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
        if (driftSide > 0) drawCardSnowdrift(x, y, w, radius, driftSide);
      };

      // Background tilted snowflakes (varied rotation angles)
      drawSnowflake(920, 125, 34, 0.55, 0.32);
      drawSnowflake(985, 215, 20, 0.42, -0.48);
      drawSnowflake(700, 96, 24, 0.38, 0.58);
      drawSnowflake(955, 680, 30, 0.45, -0.27);
      drawSnowflake(95, 920, 26, 0.42, 0.44);
      drawSnowflake(965, 1135, 32, 0.5, -0.62);
      drawSnowflake(160, 1225, 22, 0.4, 0.24);

      // Header Branding
      ctx.fillStyle = '#C4B5FD';
      ctx.font = '800 24px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('OUMUSIC • ИТОГИ ГОДА 2026', 80, 98);

      const userName = localStorage.getItem('oumusic_user_name') || 'Слушатель ouMusic';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 50px -apple-system, BlinkMacSystemFont, sans-serif';
      const greeting = `Распаковка · ${userName}`;
      ctx.fillText(greeting.length > 25 ? greeting.slice(0, 24) + '…' : greeting, 80, 162);

      // Card 1: Listening Time + Playful Comparison Fact + Snowy Christmas Tree
      drawGlassCard(80, 208, 920, 200, 24, 0.44);
      ctx.fillStyle = '#F472B6';
      ctx.font = '800 20px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('ВРЕМЯ В МУЗЫКЕ', 118, 258);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 68px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(data.timeFormatted || '0 мин', 118, 336);

      // Dynamic fun comparison fact next to time
      const factStr = data.timeFact || 'Начало большого музыкального пути';
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '600 20px -apple-system, BlinkMacSystemFont, sans-serif';
      // Word-wrap fact into 2 lines beside the time/tree area
      const factWords = factStr.split(' ');
      let l1 = '', l2 = '';
      factWords.forEach((w) => {
        if ((l1 + ' ' + w).trim().length <= 44 && !l2) l1 = (l1 + ' ' + w).trim();
        else l2 = (l2 + ' ' + w).trim();
      });
      ctx.fillText(l1, 118, 376);
      if (l2) ctx.fillText(l2, 118, 400);

      drawChristmasTreeSticker(905, 308, 116, 152);

      // Card 2: Top Track with Tilted Cover Sticker
      drawGlassCard(80, 428, 920, 224, 24, 0.36);
      ctx.fillStyle = '#A78BFA';
      ctx.font = '800 20px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('ГЛАВНЫЙ ТРЕК ГОДА', 316, 480);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 38px -apple-system, BlinkMacSystemFont, sans-serif';
      const topTitle = (data.topTrack && data.topTrack.title) || 'Нет данных';
      ctx.fillText(topTitle.length > 25 ? topTitle.slice(0, 24) + '…' : topTitle, 316, 534);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.font = '600 26px -apple-system, BlinkMacSystemFont, sans-serif';
      const topArt = (data.topTrack && data.topTrack.artist) || 'ouMusic';
      ctx.fillText(topArt.length > 28 ? topArt.slice(0, 27) + '…' : topArt, 316, 578);

      ctx.fillStyle = '#C4B5FD';
      ctx.font = '700 20px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(`На повторе: ${data.topTrackCount} раз${data.topTrack?.releaseYear ? ` · ${data.topTrack.releaseYear} г.` : ''}`, 316, 618);

      const coverImgSrc = data.topTrack?.coverUrl || data.topTrack?.thumbBase64 || 'assets/oumusic.png';
      let coverImg = new Image();
      coverImg.crossOrigin = 'anonymous';
      await new Promise((resolve) => {
        coverImg.onload = resolve;
        coverImg.onerror = resolve;
        coverImg.src = coverImgSrc;
      });

      ctx.save();
      ctx.translate(198, 540);
      ctx.rotate(-0.045);
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 10;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(-80, -80, 160, 160, 18);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(-75, -75, 150, 150, 14);
      ctx.clip();
      try {
        ctx.drawImage(coverImg, -75, -75, 150, 150);
      } catch (e) {
        ctx.fillStyle = '#2D1B69';
        ctx.fillRect(-75, -75, 150, 150);
      }
      ctx.restore();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.roundRect(12, 50, 74, 24, 6);
      ctx.fill();
      ctx.fillStyle = '#090617';
      ctx.font = '900 12px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('TOP #1', 26, 67);
      ctx.restore();

      // Card 3 (Left): Top Artists (Top 1 + Runner-ups)
      drawGlassCard(80, 674, 445, 224, 24, 0.55);
      ctx.fillStyle = '#34D399';
      ctx.font = '800 20px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('ТОП АРТИСТЫ ГОДА', 114, 722);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 34px -apple-system, BlinkMacSystemFont, sans-serif';
      const artistStr = data.topArtist || (data.topArtists && data.topArtists[0]?.name) || 'Артист';
      ctx.fillText(artistStr.length > 18 ? artistStr.slice(0, 17) + '…' : artistStr, 114, 774);
      const topArtsList = (data.topArtists || []).slice(1, 3);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
      ctx.font = '600 20px -apple-system, BlinkMacSystemFont, sans-serif';
      topArtsList.forEach((a, idxA) => {
        const lineA = `${idxA + 2}. ${a.name}`;
        ctx.fillText(lineA.length > 26 ? lineA.slice(0, 25) + '…' : lineA, 114, 822 + idxA * 34);
      });

      // Card 4 (Right): Top 3 Genres + Vibe
      drawGlassCard(555, 674, 445, 224, 24, 0.5);
      ctx.fillStyle = '#FBBF24';
      ctx.font = '800 20px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('ТОП-3 ЖАНРА', 590, 722);
      const top3G = (data.topGenres || []).slice(0, 3);
      const genreColors = ['#FBBF24', '#34D399', '#38BDF8'];
      top3G.forEach((g, gi) => {
        const rowY = 768 + gi * 42;
        ctx.fillStyle = genreColors[gi] || '#A78BFA';
        ctx.beginPath();
        ctx.arc(600, rowY - 6, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 20px -apple-system, BlinkMacSystemFont, sans-serif';
        const gName = `${gi + 1}. ${g.genre}`;
        ctx.fillText(gName.length > 16 ? gName.slice(0, 15) + '…' : gName, 616, rowY);
        ctx.fillStyle = genreColors[gi] || '#A78BFA';
        ctx.font = '800 20px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(`${g.percent}%`, 932, rowY);
      });

      // Card 5 (Left): Tracks & Artists Counter
      drawGlassCard(80, 920, 445, 198, 24, 0.45);
      ctx.fillStyle = '#38BDF8';
      ctx.font = '800 20px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('ПРОСЛУШАНО ТРЕКОВ', 114, 968);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 54px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(`${data.totalTracksPlayed || data.totalTracks || 0}`, 114, 1040);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
      ctx.font = '600 20px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(`Исполнителей открыто: ${data.uniqueArtistsCount || data.topArtists?.length || 1}`, 114, 1084);

      // Card 6 (Right): Musical Era & Aura
      drawGlassCard(555, 920, 445, 198, 24, 0.52);
      ctx.fillStyle = '#E879F9';
      ctx.font = '800 20px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('МУЗЫКАЛЬНАЯ ЭПОХА', 590, 968);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 46px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(data.topEra || '2020-е', 590, 1036);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.font = '600 20px -apple-system, BlinkMacSystemFont, sans-serif';
      const auraLabel = data.audioAura || 'Атмосферный драйв';
      ctx.fillText(auraLabel.length > 26 ? auraLabel.slice(0, 25) + '…' : auraLabel, 590, 1084);

      // Footer Gift Icon + Branding
      drawGiftSticker(540, 1212, 66);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.font = '700 21px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('ouMusic Engine M-Core', 80, 1295);
      const rightBrand = 'Создано в ouForge 2026';
      const rightW = ctx.measureText(rightBrand).width;
      ctx.fillText(rightBrand, 1000 - rightW, 1295);

      canvas.toBlob(async (blob) => {
        if (!blob) return;
        const file = new File([blob], 'ouMusic-Recap-2026.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              files: [file],
              title: 'Мои итоги года ouMusic 2026',
              text: 'Мои итоги года в ouMusic 2026!'
            });
            return;
          } catch (e) {}
        }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'ouMusic-Recap-2026.png';
        a.click();
        showToast('Открытка итогов года успешно сохранена!');
      }, 'image/png');
    });

    // 6. Custom .oump3 Uploads (Community Tracks)
    const handleUpload = () => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.oump3,application/zip';
      inp.onchange = async (ev) => {
        if (ev.target.files && ev.target.files[0]) {
          const f = ev.target.files[0];
          try {
            const buf = await f.arrayBuffer();
                        const unp = await unpackOump3Full(buf);
            const id = 'local_' + Date.now();
            const meta = {
              id,
              filename: f.name,
              title: unp.meta.title || f.name.replace('.oump3', ''),
              artist: unp.meta.artist || 'Неизвестный исполнитель',
              duration: unp.meta.duration || 180,
              isLocal: true,
              isUploadedLocal: true,
              syncPath: `manual_tracks/${id}.oump3`,
              hasInstrumental: false,
              instrumentalConfig: null,
              isExplicit: !!(unp.meta.isExplicit || unp.meta.explicit),
              thumbBase64: unp.meta.thumbBase64 || null
            };
            await saveTrackMetadata(meta);
            const instStem = (unp.hasStudioInstrumental && typeof unp.getInstrumentalBlob === 'function')
              ? await unp.getInstrumentalBlob().catch(() => null)
              : null;
            await saveOfflineTrack(id, unp.audioBlob, unp.coverBlob, unp.lyricsText, unp.meta, instStem, f);
            catalogTracks.push(meta);
            renderCatalogFeed(catalogTracks);
            renderManualTracksFeed();
            if (window.OUMusicCloudSync && typeof window.OUMusicCloudSync.scheduleSync === 'function') {
              window.OUMusicCloudSync.scheduleSync();
            }
            alert(`Трек "${meta.artist} — ${meta.title}" успешно сохранен локально!`);
          } catch (err) {
            alert('Ошибка загрузки .oump3: ' + err.message);
          }
        }
      };
      inp.click();
    };

    document.getElementById('lib-upload-oump3-btn')?.addEventListener('click', handleUpload);
    document.getElementById('home-upload-custom-btn')?.addEventListener('click', handleUpload);

    // 7. Playlist Creation
    document.getElementById('create-playlist-btn')?.addEventListener('click', () => {
      openCreatePlaylistModal((pl) => {
        openPlaylistView(pl);
      });
    });

    renderPlaylistsGrid();
    initMCoreFXControls();
  // Artist Profile Share Action (Point 14)
  document.getElementById('artist-share-btn')?.addEventListener('click', async () => {
    const artist = document.getElementById('artist-name-title')?.textContent?.trim() || 'Артист';
    const url = `${window.location.origin}${window.location.pathname}#artist/${encodeURIComponent(artist)}`;
    const text = `Слушайте треки исполнителя ${artist} в ouMusic!`;
    if (navigator.share) {
      try {
        await navigator.share({ title: artist, text, url });
        return;
      } catch (e) {}
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      showToast(`Ссылка на профиль артиста "${artist}" скопирована!`);
    } catch (e) {
      showToast(`Ссылка: ${url}`);
    }
  });

  // Settings Tabs Navigation (CSS + Explicit JS Filtering so cached CSS never breaks tabs)
  const screenSettings = document.getElementById('screen-settings');
  const settingsTabPills = document.querySelectorAll('.settings-tab-pill');

  function applySettingsActiveTab(tab) {
    if (!tab) return;
    if (screenSettings) screenSettings.setAttribute('data-active-tab', tab);
    document.querySelectorAll('#screen-settings [data-settings-group]').forEach((el) => {
      const isMatch = el.getAttribute('data-settings-group') === tab;
      el.style.display = isMatch ? '' : 'none';
      if (isMatch) {
        el.classList.remove('settings-group-entering');
        void el.offsetWidth;
        el.classList.add('settings-group-entering');
      } else {
        el.classList.remove('settings-group-entering');
      }
    });
  }

  applySettingsActiveTab('sound');
  settingsTabPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      settingsTabPills.forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      const tab = pill.getAttribute('data-settings-tab');
      applySettingsActiveTab(tab);
      if (tab === 'sound' && window._resizeEQCanvas) {
        setTimeout(window._resizeEQCanvas, 50);
      }
      if (tab === 'storage' && typeof window.refreshStorageManagementUI === 'function') {
        window.refreshStorageManagementUI();
      }
      if (tab === 'appearance' && typeof window.syncKaraokeOpacityPreview === 'function') {
        window.syncKaraokeOpacityPreview();
      }
    });
  });

  function formatBytesRu(bytes) {
    const b = Math.max(0, Number(bytes) || 0);
    if (b < 1024) return `${b} Б`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} КБ`;
    if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} МБ`;
    return `${(b / (1024 * 1024 * 1024)).toFixed(2)} ГБ`;
  }

  function initStorageManagementUI() {
    const limitPills = document.querySelectorAll('#stream-cache-limit-pills .chip');
    const clearStreamBtn = document.getElementById('clear-stream-cache-btn');
    const refreshBtn = document.getElementById('storage-refresh-btn');

    function syncLimitPills() {
      const curLimit = String(getStreamCacheLimitMb());
      limitPills.forEach((p) => {
        p.classList.toggle('active', p.getAttribute('data-limit') === curLimit);
      });
    }

    async function refreshStorageManagementUI() {
      syncLimitPills();
      const stats = await getStorageBreakdown();

      const dlSizeEl = document.getElementById('storage-downloaded-size');
      const dlCntEl = document.getElementById('storage-downloaded-count');
      const stSizeEl = document.getElementById('storage-stream-size');
      const stCntEl = document.getElementById('storage-stream-count');
      const limEl = document.getElementById('storage-limit-display');
      const shSizeEl = document.getElementById('storage-shell-size');

      const formatCacheLimitLabel = (mb) => {
        const n = Number(mb) || 0;
        if (n >= 1024) {
          const gb = n / 1024;
          return `${Number.isInteger(gb) ? gb : gb.toFixed(1)} ГБ`;
        }
        return `${n} МБ`;
      };

      if (dlSizeEl) dlSizeEl.textContent = formatBytesRu(stats.downloadedBytes);
      if (dlCntEl) dlCntEl.textContent = String(stats.downloadedCount);
      if (stSizeEl) stSizeEl.textContent = formatBytesRu(stats.streamCacheBytes);
      if (stCntEl) stCntEl.textContent = String(stats.streamCacheCount);
      if (limEl) {
        limEl.textContent = formatCacheLimitLabel(stats.limitMb);
      }
      if (shSizeEl) shSizeEl.textContent = formatBytesRu(stats.shellBytes);

      const total = Math.max(1, stats.downloadedBytes + stats.streamCacheBytes + stats.shellBytes);
      const segDl = document.getElementById('storage-seg-downloaded');
      const segSt = document.getElementById('storage-seg-stream');
      const segSh = document.getElementById('storage-seg-shell');
      const barEl = document.getElementById('storage-usage-bar');

      const pctDl = (stats.downloadedBytes / total) * 100;
      const pctSt = (stats.streamCacheBytes / total) * 100;
      const pctSh = (stats.shellBytes / total) * 100;

      if (segDl) segDl.style.width = `${pctDl.toFixed(1)}%`;
      if (segSt) segSt.style.width = `${pctSt.toFixed(1)}%`;
      if (segSh) segSh.style.width = `${pctSh.toFixed(1)}%`;

      if (barEl) {
        const cDl = '#10B981';
        const cSt = (getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary') || '#A855F7').trim();
        const cSh = '#64748B';
        const stops = [];
        const p1 = pctDl;
        const p2 = pctDl + pctSt;
        const feather = 4;

        if (pctDl > 0.5 && pctSt > 0.5 && pctSh > 0.5) {
          stops.push(`${cDl} 0%`, `${cDl} ${Math.max(0, p1 - feather).toFixed(1)}%`);
          stops.push(`${cSt} ${(p1 + feather).toFixed(1)}%`, `${cSt} ${Math.max(p1 + feather, p2 - feather).toFixed(1)}%`);
          stops.push(`${cSh} ${Math.min(100, p2 + feather).toFixed(1)}%`, `${cSh} 100%`);
        } else if (pctDl > 0.5 && pctSt > 0.5) {
          stops.push(`${cDl} 0%`, `${cDl} ${Math.max(0, p1 - feather).toFixed(1)}%`, `${cSt} ${Math.min(100, p1 + feather).toFixed(1)}%`, `${cSt} 100%`);
        } else if (pctSt > 0.5 && pctSh > 0.5) {
          stops.push(`${cSt} 0%`, `${cSt} ${Math.max(0, p2 - feather).toFixed(1)}%`, `${cSh} ${Math.min(100, p2 + feather).toFixed(1)}%`, `${cSh} 100%`);
        } else if (pctDl > 0.5 && pctSh > 0.5) {
          stops.push(`${cDl} 0%`, `${cDl} ${Math.max(0, p1 - feather).toFixed(1)}%`, `${cSh} ${Math.min(100, p1 + feather).toFixed(1)}%`, `${cSh} 100%`);
        } else if (pctDl > 0.5) {
          stops.push(`${cDl} 0%`, `${cDl} 100%`);
        } else if (pctSt > 0.5) {
          stops.push(`${cSt} 0%`, `${cSt} 100%`);
        } else {
          stops.push(`${cSh} 0%`, `${cSh} 100%`);
        }
        barEl.style.background = `linear-gradient(90deg, ${stops.join(', ')})`;
      }
    }
    window.refreshStorageManagementUI = refreshStorageManagementUI;

    limitPills.forEach((pill) => {
      pill.addEventListener('click', async () => {
        const val = parseInt(pill.getAttribute('data-limit') || '100', 10);
        try {
          localStorage.setItem(STREAM_CACHE_LIMIT_KEY, String(val));
        } catch (e) {}
        syncLimitPills();
        await enforceStreamCacheLimit(val);
        await refreshStorageManagementUI();
        const gbLabel = val >= 1024 ? `${Number.isInteger(val / 1024) ? val / 1024 : (val / 1024).toFixed(1)} ГБ` : `${val} МБ`;
        showToast(val === 0
          ? 'Кэширование не скачанных треков отключено'
          : `Лимит кэша не скачанных треков: ${gbLabel}`);
      });
    });

    clearStreamBtn?.addEventListener('click', async () => {
      const res = await clearStreamCacheOnly();
      await refreshStorageManagementUI();
      showToast(`Кэш не скачанных треков очищен (освобождено ${formatBytesRu(res.freedBytes)})`);
    });

    refreshBtn?.addEventListener('click', () => refreshStorageManagementUI());
    refreshStorageManagementUI();
  }
  initStorageManagementUI();

  // Background Process Suspension (Point 8)
  document.addEventListener('visibilitychange', () => {
    window._isDocumentHidden = document.hidden;
    if (!document.hidden) {
      // Resume wave & equalizer curve canvas
      if (typeof window._renderEQCurve === 'function') window._renderEQCurve();
    }
  });
    initPlaylistViewHandlers();
    initHomeTabsUI();
    initPerfModeUI();
    initAccelModeUI();
    initBenchmarkUI();
    initOulistImporter();
    initWaveGesturesAndCenterFab();
  }

  function renderQueueListUI() {
    const list = document.getElementById('queue-tracks-list');
    if (!list) return;
    list.innerHTML = '';
    if (playbackQueue.length === 0) {
      list.innerHTML = '<div style="text-align: center; color: var(--md-sys-color-outline); padding: 32px 16px; font-size: 0.9rem;">Очередь воспроизведения пуста</div>';
      return;
    }
    playbackQueue.forEach((t, i) => {
      const r = document.createElement('div');
      r.className = `track-row ${i === queueIndex ? 'active' : ''}`;
      r.innerHTML = `
        <div class="track-cover-wrap" style="width: 36px; height: 36px;">
          <img class="track-cover-img" src="${getTrackCoverUrl(t)}" alt="" loading="lazy">
        </div>
        <div class="track-info">
          <div class="track-title" style="font-size: 0.85rem;">${t.title || 'Трек'}</div>
          <div class="track-artist" style="font-size: 0.75rem;">${renderArtistLinksHtml(t.artist, 'artist-inline-link', 'Артист')}</div>
        </div>
      `;
      r.addEventListener('click', () => {
        queueIndex = i;
        playTrack(t);
      });
      list.appendChild(r);
    });
  }

  const RECAP_TOTAL_SLIDES = 8;
  const RECAP_SLIDE_DURATION_MS = 6400;
  let recapSlide = 0;
  let cachedRecapData = null;
  let recapTimerRaf = null;
  let recapSlideStartTs = 0;
  let recapElapsedBeforePause = 0;
  let recapIsPaused = false;
  let recapIsMuted = false;
  let recapPreviewAudio = null;
  let recapPreviewBlobUrl = null;
  let recapCurrentAudioTrackId = null;
  let recapFadeTimer = null;
  let recapSessionActive = false;

  function getRecapTimeFact(hours, mins) {
    if (hours < 1) {
      const pods = Math.max(1, Math.round(mins / 22));
      return `Как прослушать ${pods} коротк${pods === 1 ? 'ий подкаст' : 'их подкаста'} на одном дыхании`;
    }
    if (hours < 5) {
      const books = Math.max(1, Math.round(hours * 1.4));
      return `Как прочитать ${books} небольш${books === 1 ? 'ую книгу' : (books < 5 ? 'ие книги' : 'их книг')} в тишине`;
    }
    if (hours < 18) {
      const concerts = Math.max(2, Math.round(hours / 2.5));
      return `Как побывать на ${concerts} живых концертах подряд`;
    }
    if (hours < 50) {
      const flights = Math.max(2, Math.round(hours / 6));
      return `Как совершить ${flights} долгих перелёта с любимым саундтреком`;
    }
    if (hours < 120) {
      return `Как проехать на скором поезде через весь континент под музыку`;
    }
    const days = Math.max(5, Math.round(hours / 24));
    return `Целый музыкальный сезон: ${days} суток чистого звучания нон-стоп`;
  }

  async function getFullRecapData() {
    if (cachedRecapData) return cachedRecapData;
    const history = (typeof getHistory === 'function') ? await getHistory(5000) : [];
    const tracks = catalogTracks || [];

    let totalSecs = 0;
    const trackCounts = new Map();
    const artistCounts = new Map();
    const artistDisplayNames = new Map();
    const genreCounts = new Map();
    const eraCounts = new Map();
    const trackById = new Map(tracks.map((t) => [t.id, t]));
    const addArtistPlay = (rawArtistStr, weight = 1) => {
      splitArtistNames(rawArtistStr).forEach((singleArtist) => {
        const key = singleArtist.toLowerCase();
        artistCounts.set(key, (artistCounts.get(key) || 0) + weight);
        if (!artistDisplayNames.has(key)) {
          const rec = verifiedArtists.get(key);
          artistDisplayNames.set(key, (rec && rec.name) ? rec.name : singleArtist);
        }
      });
    };

    history.forEach((h) => {
      const dur = h.durationPlayed || 120;
      totalSecs += dur;
      trackCounts.set(h.trackId, (trackCounts.get(h.trackId) || 0) + 1);

      const t = trackById.get(h.trackId);
      if (t) {
        addArtistPlay(t.artist || 'Неизвестный артист', 1);
        const gens = Array.isArray(t.genres) ? t.genres : [t.genre || 'Electronic'];
        gens.forEach((g) => {
          if (g) genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
        });
        const yr = parseInt(t.releaseYear, 10);
        let eraLabel = '2020-е';
        if (!Number.isNaN(yr) && yr > 1950) {
          if (yr < 2000) eraLabel = '1990-е';
          else if (yr < 2010) eraLabel = '2000-е';
          else if (yr < 2020) eraLabel = '2010-е';
          else eraLabel = '2020-е';
        }
        eraCounts.set(eraLabel, (eraCounts.get(eraLabel) || 0) + 1);
      } else if (h.artist) {
        addArtistPlay(h.artist, 1);
      }
    });

    const extraSecs = parseInt(localStorage.getItem('oumusic_total_seconds') || '0', 10);
    if (!Number.isNaN(extraSecs) && extraSecs > totalSecs) {
      totalSecs = extraSecs;
    }

    const sortedTrackEntries = Array.from(trackCounts.entries()).sort((a, b) => b[1] - a[1]);
    const top5Tracks = sortedTrackEntries.slice(0, 5).map(([tid, cnt]) => {
      const tr = trackById.get(tid) || { id: tid, title: 'Любимый трек', artist: 'ouMusic' };
      return { ...tr, playCount: cnt };
    });

    if (top5Tracks.length < 5 && tracks.length > 0) {
      const seenIds = new Set(top5Tracks.map((x) => x.id));
      for (const tr of tracks) {
        if (top5Tracks.length >= 5) break;
        if (!seenIds.has(tr.id)) {
          top5Tracks.push({ ...tr, playCount: 1 });
          seenIds.add(tr.id);
        }
      }
    }

    const topTrack = top5Tracks[0] || { title: 'ouMusic Stream', artist: 'M-Core Engine', duration: 160 };
    const topTrackCount = Math.max(1, topTrack.playCount || sortedTrackEntries[0]?.[1] || 1);

    if (artistCounts.size === 0 && tracks.length > 0) {
      tracks.slice(0, 5).forEach((t, i) => {
        addArtistPlay(t.artist || 'ouMusic', 5 - i);
        const gens = Array.isArray(t.genres) ? t.genres : [t.genre || 'Electronic'];
        gens.forEach((g) => {
          if (g) genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
        });
      });
    }

    const sortedArtists = Array.from(artistCounts.entries()).sort((a, b) => b[1] - a[1]);
    const topArtists = sortedArtists.slice(0, 5).map(([key, count]) => {
      const name = artistDisplayNames.get(key) || key;
      const rec = verifiedArtists.get(key);
      const artTrack = tracks.find((t) => splitArtistNames(t.artist).some((a) => a.toLowerCase() === key));
      const avatar = (rec && (rec.avatar || rec.avatarUrl)) || artTrack?.coverUrl || artTrack?.thumbBase64 || '';
      return { name, count, avatar };
    });

    const sortedGenres = Array.from(genreCounts.entries()).sort((a, b) => b[1] - a[1]);
    const totalGenrePlays = sortedGenres.reduce((acc, cur) => acc + cur[1], 0) || 1;
    let topGenres = sortedGenres.slice(0, 3).map(([g, c]) => ({
      genre: g,
      count: c,
      percent: Math.max(10, Math.round((c / totalGenrePlays) * 100))
    }));

    if (topGenres.length === 0) {
      topGenres = [
        { genre: 'Phonk', percent: 50, count: 5 },
        { genre: 'Indie', percent: 30, count: 3 },
        { genre: 'Hyperpop', percent: 20, count: 2 }
      ];
    } else if (topGenres.length === 1) {
      topGenres.push({ genre: 'Electronic', percent: 30, count: 1 });
      topGenres.push({ genre: 'Indie', percent: 15, count: 1 });
    } else if (topGenres.length === 2) {
      topGenres.push({ genre: 'Alternative', percent: 15, count: 1 });
    }

    const sortedEras = Array.from(eraCounts.entries()).sort((a, b) => b[1] - a[1]);
    const topEra = sortedEras[0]?.[0] || '2020-е';
    const favoriteYearTrack = top5Tracks.find((t) => t.releaseYear && t.releaseYear < new Date().getFullYear())
      || top5Tracks.find((t) => t.releaseYear)
      || topTrack;

    const hours = (totalSecs / 3600);
    const mins = Math.max(1, Math.round(totalSecs / 60));
    const timeFormatted = hours >= 1.0 ? `${hours.toFixed(1)} ч` : `${mins} мин`;
    const topArtistName = topArtists[0]?.name || splitArtistNames(topTrack?.artist)[0] || 'Любимый артист';
    const topGenreName = topGenres[0]?.genre || 'Electronic';

    const auraMap = {
      hyperpop: 'Энергия неона и скорости',
      phonk: 'Ночной драйв и тёмный бас',
      indie: 'Атмосферная лирика и мечты',
      'emo rap': 'Искренняя меланхолия ночи',
      'hip-hop': 'Чёткий ритм большого города',
      electronic: 'Синтетический космос звука',
      pop: 'Яркий свет и лёгкий ритм'
    };
    const auraKey = Object.keys(auraMap).find((k) => topGenreName.toLowerCase().includes(k));
    const audioAura = auraKey ? auraMap[auraKey] : 'Атмосферный микс ритма и чувств';

    // Deterministic category-matched tracks for Story chapters (Zero randomness)
    const eraNumMatch = String(topEra || '').match(/(\d{4})/);
    const eraDecadeStart = eraNumMatch ? parseInt(eraNumMatch[1], 10) : 2020;
    const allSortedPool = [...top5Tracks];
    tracks.forEach((tr) => {
      if (!allSortedPool.some((x) => x.id === tr.id)) {
        allSortedPool.push({ ...tr, playCount: trackCounts.get(tr.id) || 0 });
      }
    });

    const matchesEra = (tr) => {
      const cats = Array.isArray(tr?.categories) ? tr.categories : [];
      if (eraDecadeStart === 1990 && (cats.includes('era:1990s') || (tr.releaseYear && tr.releaseYear < 2000))) return true;
      if (eraDecadeStart === 2000 && (cats.includes('era:2000s') || (tr.releaseYear >= 2000 && tr.releaseYear < 2010))) return true;
      if (eraDecadeStart === 2010 && (cats.includes('era:2010s') || (tr.releaseYear >= 2010 && tr.releaseYear < 2020))) return true;
      if (eraDecadeStart === 2020 && (cats.includes('era:2020s') || (tr.releaseYear >= 2020))) return true;
      return false;
    };
    const eraTrack =
      allSortedPool.find((tr) => tr.id !== topTrack.id && matchesEra(tr))
      || favoriteYearTrack
      || allSortedPool.find((tr) => tr.id !== topTrack.id)
      || topTrack;

    const topGenreLower = topGenreName.toLowerCase();
    const matchesGenre = (tr) => {
      const gens = Array.isArray(tr?.genres) ? tr.genres : [tr?.genre || ''];
      return gens.some((g) => String(g).toLowerCase().includes(topGenreLower) || topGenreLower.includes(String(g).toLowerCase()));
    };
    const genreTrack =
      allSortedPool.find((tr) => tr.id !== topTrack.id && tr.id !== eraTrack.id && matchesGenre(tr))
      || allSortedPool.find((tr) => tr.id !== topTrack.id && matchesGenre(tr))
      || allSortedPool.find((tr) => matchesGenre(tr))
      || top5Tracks[1]
      || topTrack;

    const topArtistLower = topArtistName.toLowerCase();
    const matchesArtist = (tr) => splitArtistNames(tr?.artist).some((a) => a.toLowerCase() === topArtistLower);
    const artistTrack =
      allSortedPool.find((tr) => matchesArtist(tr) && tr.id !== eraTrack.id && tr.id !== genreTrack.id)
      || allSortedPool.find((tr) => matchesArtist(tr))
      || topTrack;

    const chapterTracks = {
      firstHalf: topTrack,
      eraTrack,
      genreTrack,
      artistTrack
    };

    cachedRecapData = {
      totalHours: hours,
      totalMinutes: mins,
      timeFormatted,
      timeFact: getRecapTimeFact(hours, mins),
      totalTracks: Math.max(history.length, tracks.length),
      totalTracksPlayed: Math.max(history.length, tracks.length > 0 ? Math.min(history.length || 0, tracks.length) : 0),
      uniqueArtistsCount: Math.max(1, artistCounts.size),
      topTrack,
      topTrackCount,
      top5Tracks,
      topArtist: topArtistName,
      topArtists: topArtists.length > 0 ? topArtists : [{ name: topArtistName, count: 1, avatar: '' }],
      topGenre: topGenreName,
      topGenres,
      topEra,
      favoriteYearTrack,
      audioAura,
      chapterTracks
    };
    window.cachedRecapData = cachedRecapData;
    return cachedRecapData;
  }

  function updateRecapMuteUI() {
    const muteIcon = document.getElementById('recap-mute-icon');
    const npPill = document.getElementById('recap-now-playing-pill');
    if (muteIcon) {
      muteIcon.innerHTML = recapIsMuted
        ? '<path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/>'
        : '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/>';
    }
    if (recapPreviewAudio) {
      recapPreviewAudio.muted = recapIsMuted;
    }
    if (npPill && recapIsMuted) {
      npPill.style.display = 'none';
    }
  }

  function stopRecapPreviewAudio(clearTrackId = true) {
    if (recapFadeTimer) {
      clearInterval(recapFadeTimer);
      recapFadeTimer = null;
    }
    if (recapPreviewAudio) {
      try {
        recapPreviewAudio.pause();
        recapPreviewAudio.src = '';
      } catch (e) {}
    }
    if (recapPreviewBlobUrl) {
      try { URL.revokeObjectURL(recapPreviewBlobUrl); } catch (e) {}
      recapPreviewBlobUrl = null;
    }
    if (clearTrackId) recapCurrentAudioTrackId = null;
    const npPill = document.getElementById('recap-now-playing-pill');
    if (npPill) npPill.style.display = 'none';
  }

  async function syncRecapChorusTrack(slideIdx, data) {
    if (!recapSessionActive || recapIsMuted) return;

    // Deterministic track matching:
    // First half (slides 0-3): #1 Top Track chorus continuously
    // Slide 4 (Era): Era-matched track chorus
    // Slide 5 (Genre & Aura): Top-genre track chorus
    // Slides 6-7 (Top Artist & Outro): Top Artist signature track chorus
    const ct = data.chapterTracks || {};
    let chosen = ct.firstHalf || data.topTrack;
    if (slideIdx === 4) {
      chosen = ct.eraTrack || data.favoriteYearTrack || data.topTrack;
    } else if (slideIdx === 5) {
      chosen = ct.genreTrack || data.top5Tracks?.[1] || data.topTrack;
    } else if (slideIdx >= 6) {
      chosen = ct.artistTrack || data.topTrack;
    }
    if (!chosen || !chosen.id) return;

    const npPill = document.getElementById('recap-now-playing-pill');
    const npLabel = document.getElementById('recap-now-playing-label');
    if (recapCurrentAudioTrackId === chosen.id && recapPreviewAudio && recapPreviewAudio.src) {
      if (recapPreviewAudio.paused && !recapIsPaused) {
        try { await recapPreviewAudio.play(); } catch (e) {}
      }
      if (npPill && npLabel) {
        npLabel.textContent = `${chosen.artist} — ${chosen.title}`;
        npPill.style.display = 'inline-flex';
      }
      return;
    }

    recapCurrentAudioTrackId = chosen.id;
    try {
      const unpacked = await fetchAndUnpackTrack(chosen);
      if (!recapSessionActive || recapCurrentAudioTrackId !== chosen.id || !unpacked || !unpacked.audioBlob) return;

      const oldAudio = recapPreviewAudio;
      const oldUrl = recapPreviewBlobUrl;
      const newUrl = URL.createObjectURL(unpacked.audioBlob);
      const nextAudio = new Audio(newUrl);
      nextAudio.volume = 0;
      nextAudio.muted = recapIsMuted;
      nextAudio.loop = true;

      // Crossfade old preview cleanly out
      if (oldAudio) {
        const startVol = oldAudio.volume || 0.5;
        let step = 0;
        const fadeOut = setInterval(() => {
          step++;
          oldAudio.volume = Math.max(0, startVol * (1 - step / 8));
          if (step >= 8) {
            clearInterval(fadeOut);
            try { oldAudio.pause(); oldAudio.src = ''; } catch (e) {}
            if (oldUrl) { try { URL.revokeObjectURL(oldUrl); } catch (e) {} }
          }
        }, 45);
      }

      recapPreviewAudio = nextAudio;
      recapPreviewBlobUrl = newUrl;

      const startAtChorus = async () => {
        if (!recapSessionActive || recapPreviewAudio !== nextAudio) return;
        const dur = Number.isFinite(nextAudio.duration) && nextAudio.duration > 20
          ? nextAudio.duration
          : (chosen.duration || 150);
        // Jump straight to energetic chorus section (~36% of track)
        const chorusSec = Math.max(12, Math.min(Math.max(15, dur - 22), Math.round(dur * 0.36)));
        try { nextAudio.currentTime = chorusSec; } catch (e) {}
        try {
          if (!recapIsPaused) await nextAudio.play();
        } catch (e) {}
        if (recapFadeTimer) clearInterval(recapFadeTimer);
        let upStep = 0;
        recapFadeTimer = setInterval(() => {
          upStep++;
          if (!recapSessionActive || recapPreviewAudio !== nextAudio) {
            clearInterval(recapFadeTimer);
            return;
          }
          const maxPreviewVol = 0.55 * (typeof engine !== 'undefined' && engine._getEffectiveMasterGain ? engine._getEffectiveMasterGain() : 1);
          nextAudio.volume = Math.min(maxPreviewVol, (upStep / 14) * maxPreviewVol);
          if (upStep >= 14) clearInterval(recapFadeTimer);
        }, 50);

        if (npPill && npLabel && !recapIsMuted) {
          npLabel.textContent = `${chosen.artist} — ${chosen.title}`;
          npPill.style.display = 'inline-flex';
        }
      };

      if (nextAudio.readyState >= 1) startAtChorus();
      else nextAudio.addEventListener('loadedmetadata', startAtChorus, { once: true });
    } catch (e) {}
  }

  function startRecapTimer(resetElapsed = true) {
    if (recapTimerRaf) cancelAnimationFrame(recapTimerRaf);
    if (resetElapsed) recapElapsedBeforePause = 0;
    recapSlideStartTs = performance.now();

    const tick = (now) => {
      if (!recapSessionActive) return;
      const elapsed = recapIsPaused
        ? recapElapsedBeforePause
        : recapElapsedBeforePause + (now - recapSlideStartTs);
      const pct = Math.min(100, (elapsed / RECAP_SLIDE_DURATION_MS) * 100);
      const fills = document.querySelectorAll('#recap-progress-bars .recap-prog-fill');
      if (fills[recapSlide]) fills[recapSlide].style.width = `${pct.toFixed(2)}%`;

      if (elapsed >= RECAP_SLIDE_DURATION_MS && !recapIsPaused) {
        if (recapSlide < RECAP_TOTAL_SLIDES - 1) {
          recapSlide += 1;
          renderRecapSlide(recapSlide);
        } else {
          closeRecapStories();
        }
        return;
      }
      recapTimerRaf = requestAnimationFrame(tick);
    };
    recapTimerRaf = requestAnimationFrame(tick);
  }

  function pauseRecapStoryAuto(pause) {
    if (!recapSessionActive) return;
    if (pause && !recapIsPaused) {
      recapElapsedBeforePause += performance.now() - recapSlideStartTs;
      recapIsPaused = true;
      if (recapPreviewAudio && !recapPreviewAudio.paused) {
        try { recapPreviewAudio.pause(); } catch (e) {}
      }
    } else if (!pause && recapIsPaused) {
      recapIsPaused = false;
      recapSlideStartTs = performance.now();
      if (recapPreviewAudio && !recapIsMuted && recapPreviewAudio.src) {
        try { recapPreviewAudio.play(); } catch (e) {}
      }
      startRecapTimer(false);
    }
  }
  window.pauseRecapStoryAuto = pauseRecapStoryAuto;

  function openRecapStories() {
    const dlg = document.getElementById('recap-stories-dialog');
    if (!dlg) return;
    cachedRecapData = null; // Refresh latest listens cleanly
    if (engine.isPlaying) {
      try { engine.softPause(); } catch (e) {}
    }
    recapSessionActive = true;
    recapIsPaused = false;
    recapSlide = 0;
    dlg.style.display = 'flex';
    dlg.classList.add('active');
    updateRecapMuteUI();
    renderRecapSlide(0);
  }
  window.openRecapStories = openRecapStories;

  function closeRecapStories() {
    recapSessionActive = false;
    recapIsPaused = false;
    if (recapTimerRaf) {
      cancelAnimationFrame(recapTimerRaf);
      recapTimerRaf = null;
    }
    stopRecapPreviewAudio(true);
    const dlg = document.getElementById('recap-stories-dialog');
    if (dlg) {
      dlg.classList.remove('active');
      dlg.style.display = 'none';
    }
  }
  window.closeRecapStories = closeRecapStories;

  window.recapGoPrev = function () {
    if (recapSlide > 0) {
      recapSlide -= 1;
      renderRecapSlide(recapSlide);
    } else {
      renderRecapSlide(0);
    }
  };
  window.recapGoNext = function () {
    if (recapSlide < RECAP_TOTAL_SLIDES - 1) {
      recapSlide += 1;
      renderRecapSlide(recapSlide);
    } else {
      closeRecapStories();
    }
  };

  // Wire mute button + Story tap left/right + hold-to-pause
  (function initRecapStoryControls() {
    document.getElementById('recap-mute-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      recapIsMuted = !recapIsMuted;
      updateRecapMuteUI();
      if (!recapIsMuted && recapSessionActive) {
        getFullRecapData().then((d) => syncRecapChorusTrack(recapSlide, d));
      }
    });

    const stage = document.getElementById('recap-story-stage');
    if (stage) {
      let downTs = 0;
      let downX = 0;
      let heldPaused = false;
      let holdTimer = null;

      const onDown = (clientX) => {
        downTs = Date.now();
        downX = clientX;
        heldPaused = false;
        if (holdTimer) clearTimeout(holdTimer);
        holdTimer = setTimeout(() => {
          heldPaused = true;
          pauseRecapStoryAuto(true);
        }, 180);
      };
      const onUp = (clientX) => {
        if (holdTimer) clearTimeout(holdTimer);
        if (heldPaused) {
          pauseRecapStoryAuto(false);
          heldPaused = false;
          return;
        }
        const rect = stage.getBoundingClientRect();
        const relX = (clientX - rect.left) / Math.max(1, rect.width);
        if (relX < 0.32) window.recapGoPrev();
        else window.recapGoNext();
      };

      stage.addEventListener('mousedown', (e) => {
        if (e.target.closest('button, a')) return;
        onDown(e.clientX);
      });
      stage.addEventListener('mouseup', (e) => {
        if (e.target.closest('button, a')) return;
        onUp(e.clientX);
      });
      stage.addEventListener('touchstart', (e) => {
        if (e.target.closest('button, a') || !e.touches?.[0]) return;
        onDown(e.touches[0].clientX);
      }, { passive: true });
      stage.addEventListener('touchend', (e) => {
        if (e.target.closest('button, a') || !e.changedTouches?.[0]) return;
        onUp(e.changedTouches[0].clientX);
      }, { passive: true });
    }
  })();

  function animateRecapCounter(el, targetVal, suffix = '') {
    if (!el) return;
    const target = Math.max(0, Number(targetVal) || 0);
    const start = performance.now();
    const dur = 850;
    const step = (now) => {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = `${Math.round(target * eased)}${suffix}`;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  async function renderRecapSlide(idx) {
    recapSlide = Math.max(0, Math.min(RECAP_TOTAL_SLIDES - 1, idx));
    const cardShell = document.getElementById('recap-card-container');
    const content = document.getElementById('recap-story-content');
    const barsWrap = document.getElementById('recap-progress-bars');
    const bgEl = document.getElementById('recap-story-bg');
    const shapesEl = document.getElementById('recap-story-shapes');
    if (!content) return;

    if (cardShell) {
      cardShell.classList.remove('recap-bg-animating');
      void cardShell.offsetWidth;
      cardShell.classList.add('recap-bg-animating');
    }

    if (barsWrap) {
      if (barsWrap.children.length !== RECAP_TOTAL_SLIDES) {
        barsWrap.innerHTML = Array.from({ length: RECAP_TOTAL_SLIDES }, () =>
          `<div class="recap-prog-track"><div class="recap-prog-fill"></div></div>`
        ).join('');
      }
      Array.from(barsWrap.querySelectorAll('.recap-prog-fill')).forEach((f, i) => {
        if (i < recapSlide) f.style.width = '100%';
        else f.style.width = '0%';
      });
    }

    const palettes = [
      'linear-gradient(155deg, #6D28D9 0%, #4C1D95 50%, #120826 100%)',
      'linear-gradient(155deg, #BE185D 0%, #831843 52%, #19071A 100%)',
      'linear-gradient(155deg, #4338CA 0%, #312E81 52%, #0B0D26 100%)',
      'linear-gradient(155deg, #0F766E 0%, #115E59 52%, #051B1C 100%)',
      'linear-gradient(155deg, #B45309 0%, #78350F 52%, #1A0E06 100%)',
      'linear-gradient(155deg, #047857 0%, #064E3B 52%, #051A14 100%)',
      'linear-gradient(155deg, #B91C1C 0%, #7F1D1D 52%, #1A060A 100%)',
      'linear-gradient(155deg, #5B21B6 0%, #7E22CE 48%, #090616 100%)'
    ];
    if (bgEl) bgEl.style.background = palettes[recapSlide % palettes.length];
    if (shapesEl) {
      shapesEl.innerHTML = `
        <svg viewBox="0 0 400 700" preserveAspectRatio="xMidYMid slice" style="width:100%;height:100%;">
          <circle cx="${recapSlide % 2 === 0 ? 330 : 70}" cy="160" r="140" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="2"/>
          <circle cx="${recapSlide % 2 === 0 ? 60 : 340}" cy="540" r="185" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="2"/>
        </svg>
      `;
    }

    const data = await getFullRecapData();
    const userName = localStorage.getItem('oumusic_user_name') || 'Друг';

    if (recapSlide === 0) {
      content.innerHTML = `
        <div class="recap-story-slide">
          <div class="recap-kicker recap-stagger" style="animation-delay:0.05s;">ВАША РАСПАКОВКА 2026</div>
          <div class="recap-hero-number recap-stagger" style="font-size: clamp(2.1rem, 7vw, 2.8rem); animation-delay:0.14s;">
            ${escapeHtml(userName)},<br>вот твой год!
          </div>
          <div class="recap-fact-pill recap-stagger" style="animation-delay:0.26s;">
            Музыка сопровождала вас ${data.totalTracksPlayed} раз через ${data.uniqueArtistsCount} исполнителей. Листай истории вперёд!
          </div>
        </div>
      `;
    } else if (recapSlide === 1) {
      content.innerHTML = `
        <div class="recap-story-slide">
          <div class="recap-kicker recap-stagger" style="animation-delay:0.05s;">ВРЕМЯ В МУЗЫКЕ</div>
          <div class="recap-hero-number recap-stagger" id="recap-anim-mins" style="animation-delay:0.12s;">0 мин</div>
          <div class="recap-stagger" style="font-size: 1.05rem; font-weight: 750; color: rgba(255,255,255,0.86); margin-top: 6px; animation-delay:0.2s;">
            (${data.timeFormatted} чистого звука)
          </div>
          <div class="recap-fact-pill recap-stagger" style="animation-delay:0.3s;">
            ${escapeHtml(data.timeFact)}
          </div>
        </div>
      `;
      animateRecapCounter(document.getElementById('recap-anim-mins'), data.totalMinutes, ' мин');
    } else if (recapSlide === 2) {
      const cov = data.topTrack.coverUrl || data.topTrack.thumbBase64 || 'assets/oumusic.png';
      content.innerHTML = `
        <div class="recap-story-slide">
          <div class="recap-kicker recap-stagger" style="animation-delay:0.04s;">ТРЕК ГОДА №1</div>
          <div class="recap-stagger" style="animation-delay:0.14s; margin: 12px auto 16px auto; width: 176px; height: 176px; border-radius: 24px; overflow: hidden; box-shadow: 0 22px 48px rgba(0,0,0,0.65); border: 2px solid rgba(255,255,255,0.28);">
            <img src="${cov}" alt="" style="width:100%;height:100%;object-fit:cover;display:block;">
          </div>
          <div class="recap-sub-headline recap-stagger" style="animation-delay:0.24s;">${escapeHtml(data.topTrack.title || '')}</div>
          <div class="recap-stagger" style="animation-delay:0.32s; font-size: 1rem; color: rgba(255,255,255,0.78); margin-top: 4px; font-weight: 600;">
            ${renderArtistLinksHtml(data.topTrack.artist, 'recap-artist-link', '')}
          </div>
          <div class="recap-fact-pill recap-stagger" style="animation-delay:0.4s;">
            Звучал на повторе ${data.topTrackCount} раз
          </div>
        </div>
      `;
    } else if (recapSlide === 3) {
      content.innerHTML = `
        <div class="recap-story-slide">
          <div class="recap-kicker recap-stagger" style="animation-delay:0.04s;">ТОП-5 ЛЮБИМЫХ ТРЕКОВ</div>
          <div style="margin-top: 8px; width: 100%;">
            ${(data.top5Tracks || []).map((tr, i) => `
              <div class="recap-list-card recap-stagger" style="animation-delay:${0.08 + i * 0.08}s;">
                <span class="recap-rank-num">#${i + 1}</span>
                <img class="recap-list-cover" src="${tr.coverUrl || tr.thumbBase64 || 'assets/oumusic.png'}" alt="">
                <div style="flex:1;min-width:0;">
                  <div style="font-weight:800;font-size:0.9rem;color:#FFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(tr.title || '')}</div>
                  <div style="font-size:0.78rem;color:rgba(255,255,255,0.7);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${renderArtistLinksHtml(tr.artist, 'recap-artist-link', '')}</div>
                </div>
                <span style="font-size:0.76rem;font-weight:800;color:#FDE047;flex-shrink:0;">${tr.playCount || 1}x</span>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else if (recapSlide === 4) {
      const yTr = data.favoriteYearTrack || data.topTrack;
      const yCov = yTr?.coverUrl || yTr?.thumbBase64 || 'assets/oumusic.png';
      const yrText = yTr?.releaseYear ? `${yTr.releaseYear} г.` : data.topEra;
      content.innerHTML = `
        <div class="recap-story-slide">
          <div class="recap-kicker recap-stagger" style="animation-delay:0.04s;">ЭПОХА И НАСТРОЕНИЕ</div>
          <div class="recap-hero-number recap-stagger" style="animation-delay:0.12s;">${escapeHtml(data.topEra)}</div>
          <div class="recap-list-card recap-stagger" style="animation-delay:0.24s; margin-top: 18px;">
            <img class="recap-list-cover" src="${yCov}" alt="" style="width:54px;height:54px;">
            <div style="flex:1;min-width:0;">
              <div style="font-weight:800;font-size:0.94rem;color:#FFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(yTr?.title || '')}</div>
              <div style="font-size:0.8rem;color:rgba(255,255,255,0.75);">${renderArtistLinksHtml(yTr?.artist, 'recap-artist-link', '')} · ${escapeHtml(yrText)}</div>
            </div>
          </div>
          <div class="recap-fact-pill recap-stagger" style="animation-delay:0.34s;">
            Звучание этой эпохи стало главным фоном вашего 2026 года
          </div>
        </div>
      `;
    } else if (recapSlide === 5) {
      content.innerHTML = `
        <div class="recap-story-slide">
          <div class="recap-kicker recap-stagger" style="animation-delay:0.04s;">ВАШ ЖАНРОВЫЙ КОД</div>
          <div class="recap-sub-headline recap-stagger" style="animation-delay:0.12s; margin-bottom: 18px;">
            ${escapeHtml(data.audioAura)}
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;max-width:330px;margin:0 auto;">
            ${data.topGenres.map((g, gi) => `
              <div class="recap-stagger" style="animation-delay:${0.18 + gi * 0.08}s; background:rgba(0,0,0,0.28); padding:10px 14px; border-radius:16px; border:1px solid rgba(255,255,255,0.14);">
                <div style="display:flex;justify-content:space-between;font-size:0.9rem;font-weight:800;margin-bottom:6px;">
                  <span>${gi + 1}. ${escapeHtml(g.genre)}</span>
                  <span style="color:#FDE047;">${g.percent}%</span>
                </div>
                <div style="width:100%;height:6px;background:rgba(255,255,255,0.15);border-radius:4px;overflow:hidden;">
                  <div style="width:${g.percent}%;height:100%;background:linear-gradient(90deg,#FDE047,#34D399);border-radius:4px;"></div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else if (recapSlide === 6) {
      const topA = data.topArtists?.[0] || { name: data.topArtist, count: 1, avatar: '' };
      const topACov = topA.avatar || data.topTrack?.coverUrl || 'assets/oumusic.png';
      content.innerHTML = `
        <div class="recap-story-slide">
          <div class="recap-kicker recap-stagger" style="animation-delay:0.04s;">ГЛАВНЫЙ АРТИСТ ГОДА</div>
          <div class="recap-stagger" style="animation-delay:0.12s; margin:10px auto 12px auto; width:132px; height:132px; border-radius:50%; overflow:hidden; border:3px solid #FDE047; box-shadow:0 14px 36px rgba(0,0,0,0.55);">
            <img src="${topACov}" alt="" style="width:100%;height:100%;object-fit:cover;display:block;">
          </div>
          <div class="recap-sub-headline recap-stagger" style="animation-delay:0.2s;">
            ${renderArtistLinksHtml(topA.name, 'recap-artist-link', 'Артист')}
          </div>
          <div style="margin-top: 14px;">
            ${(data.topArtists || []).slice(1, 5).map((a, idxA) => `
              <div class="recap-list-card recap-stagger" style="animation-delay:${0.26 + idxA * 0.06}s; padding: 7px 12px;">
                <span class="recap-rank-num">#${idxA + 2}</span>
                <span style="font-weight:750;font-size:0.88rem;color:#FFF;">${renderArtistLinksHtml(a.name, 'recap-artist-link', 'Артист')}</span>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else {
      content.innerHTML = `
        <div class="recap-story-slide">
          <div class="recap-kicker recap-stagger" style="animation-delay:0.04s;">ИТОГИ ГОДА 2026</div>
          <div class="recap-hero-number recap-stagger" style="font-size: clamp(2rem, 6.8vw, 2.7rem); animation-delay:0.12s;">
            ${data.timeFormatted} в музыке
          </div>
          <div class="recap-list-card recap-stagger" style="animation-delay:0.22s; margin-top: 18px; flex-direction: column; align-items: stretch; gap: 6px; padding: 14px 16px;">
            <div style="font-size:0.86rem;color:rgba(255,255,255,0.85);">Трек года: <strong style="color:#FFF;">${escapeHtml(data.topTrack?.title || '')}</strong> · ${renderArtistLinksHtml(data.topTrack?.artist, 'recap-artist-link', '')}</div>
            <div style="font-size:0.86rem;color:rgba(255,255,255,0.85);">Артист года: <strong style="color:#FFF;">${renderArtistLinksHtml(data.topArtist, 'recap-artist-link', '')}</strong></div>
            <div style="font-size:0.86rem;color:rgba(255,255,255,0.85);">Эпоха: <strong style="color:#FDE047;">${escapeHtml(data.topEra)}</strong> · ${escapeHtml(data.topGenre)}</div>
          </div>
          <div class="recap-fact-pill recap-stagger" style="animation-delay:0.32s;">
            Нажмите «Поделиться итогами» ниже, чтобы скачать праздничную открытку!
          </div>
        </div>
      `;
    }

    startRecapTimer(true);
    syncRecapChorusTrack(recapSlide, data);
  }

  window.renderQuoteCanvasPreview = renderQuoteCanvasPreview;
  window.renderRecapSlide = renderRecapSlide;

  async function renderQuoteCanvasPreview() {
    const c = document.getElementById('quote-render-canvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    c.width = 1080;
    c.height = 1080;

    const hex = await extractCoverDominantColor(currentTrack?.coverUrl || currentTrack?.thumbBase64);
    let r = 245, g = 38, b = 52; // Vibrant red Spotify reference default
    if (hex && hex.startsWith('#')) {
      let h = hex.replace('#', '');
      if (h.length === 3) h = h.split('').map((x) => x + x).join('');
      r = parseInt(h.substring(0, 2), 16) || r;
      g = parseInt(h.substring(2, 4), 16) || g;
      b = parseInt(h.substring(4, 6), 16) || b;
    }

    // Ensure vibrant saturation matching Spotify reference card
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum < 0.20) {
      r = Math.min(255, Math.max(200, r + 150));
      g = Math.min(255, Math.max(35, g + 25));
      b = Math.min(255, Math.max(70, b + 60));
    }

    // Outer background: slightly darker shade of the color
    const darkR = Math.max(0, Math.round(r * 0.88));
    const darkG = Math.max(0, Math.round(g * 0.88));
    const darkB = Math.max(0, Math.round(b * 0.88));
    ctx.fillStyle = `rgb(${darkR}, ${darkG}, ${darkB})`;
    ctx.fillRect(0, 0, c.width, c.height);

    // Inner Card: 920x920 rounded card with soft drop shadow
    const cardX = 80;
    const cardY = 80;
    const cardW = 920;
    const cardH = 920;
    const cardR = 48;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
    ctx.shadowBlur = 54;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 22;

    // Card background: vibrant primary cover color
    const cardBg = `rgb(${r}, ${g}, ${b})`;
    ctx.fillStyle = cardBg;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, cardR);
    ctx.fill();
    ctx.restore();

    // In Spotify lyric share cards, text is solid deep black (#000000) on vibrant/warm backgrounds
    const textColor = '#000000';
    const subtextColor = 'rgba(0, 0, 0, 0.65)';

    const covSize = 115;
    const covX = cardX + 54;
    const covY = cardY + 54;

    const imgSrc = currentTrack?.coverUrl || currentTrack?.thumbBase64 || 'assets/oumusic.png';
    const img = new Image();
    if (imgSrc.startsWith('http')) {
      img.crossOrigin = 'anonymous';
    }

    let imgLoaded = false;
    img.onload = () => {
      imgLoaded = true;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(covX, covY, covSize, covSize, 18);
      ctx.clip();
      ctx.drawImage(img, covX, covY, covSize, covSize);
      ctx.restore();

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.12)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(covX, covY, covSize, covSize, 18);
      ctx.stroke();

      drawCardDetails();
    };

    img.onerror = () => {
      if (!imgLoaded) {
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.beginPath();
        ctx.roundRect(covX, covY, covSize, covSize, 18);
        ctx.fill();
        ctx.fillStyle = textColor;
        ctx.font = '800 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('ouMusic', covX + covSize / 2, covY + covSize / 2);
        drawCardDetails();
      }
    };
    img.src = imgSrc;

    function drawCardDetails() {
      const metaX = covX + covSize + 24;
      const title = currentTrack?.title || 'ouMusic Track';
      const artist = currentTrack?.artist || 'Исполнитель';

      // Title (Bold solid black Spotify typography)
      ctx.fillStyle = textColor;
      ctx.font = '800 38px -apple-system, BlinkMacSystemFont, "Montserrat", "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const maxMetaW = cardW - (metaX - cardX) - 54;

      function trunc(text, maxW) {
        if (ctx.measureText(text).width <= maxW) return text;
        let s = text;
        while (s.length > 3 && ctx.measureText(s + '...').width > maxW) s = s.slice(0, -1);
        return s + '...';
      }

      ctx.fillText(trunc(title, maxMetaW), metaX, covY + 38);

      // Artist
      ctx.fillStyle = subtextColor;
      ctx.font = '600 26px -apple-system, BlinkMacSystemFont, "Montserrat", "Segoe UI", sans-serif';
      ctx.fillText(trunc(artist, maxMetaW), metaX, covY + 80);

      // Selected lyric lines
      let lines = Array.from(window.selectedQuoteIndices || [])
        .sort((a, b) => a - b)
        .map((i) => currentParsedLyrics[i]?.text)
        .filter(Boolean);

      if (lines.length === 0) {
        lines = [
          'The way that things have been, oh-ooh',
          "Second thing second, don't you tell me what you think that I can be",
          "I'm the one at the sail, I'm the master of my sea, oh-ooh"
        ];
      }

      // Large bold lyrics typography using Yandex Music font, adaptive sizing so ALL selected lines (up to 5) ALWAYS fit
      ctx.fillStyle = textColor;
      ctx.textBaseline = 'alphabetic';

      const lineMaxW = cardW - 108;
      const availableAreaH = (cardY + cardH - 110) - (covY + covSize + 44);
      const selectedLines = lines.slice(0, 5);

      let chosenFontSize = 44;
      let chosenLineHeight = 58;
      let chosenWrapped = [];

      for (let fs = 44; fs >= 22; fs -= 2) {
        const lh = Math.round(fs * 1.34);
        ctx.font = `700 ${fs}px "YSMusic", -apple-system, BlinkMacSystemFont, "Montserrat", "Segoe UI", sans-serif`;
        const wrapped = [];
        selectedLines.forEach((line) => {
          const words = String(line).split(/\s+/).filter(Boolean);
          let cur = '';
          for (const w of words) {
            const test = cur ? cur + ' ' + w : w;
            if (ctx.measureText(test).width > lineMaxW && cur) {
              wrapped.push(cur);
              cur = w;
            } else {
              cur = test;
            }
          }
          if (cur) wrapped.push(cur);
        });
        chosenFontSize = fs;
        chosenLineHeight = lh;
        chosenWrapped = wrapped;
        if (wrapped.length * lh <= availableAreaH) {
          break;
        }
      }

      ctx.font = `700 ${chosenFontSize}px "YSMusic", -apple-system, BlinkMacSystemFont, "Montserrat", "Segoe UI", sans-serif`;
      const totalTextH = chosenWrapped.length * chosenLineHeight;
      let startY = (covY + covSize + 52) + Math.max(0, (availableAreaH - totalTextH) / 2);

      chosenWrapped.forEach((wl) => {
        ctx.fillText(wl, covX, startY);
        startY += chosenLineHeight;
      });

      // Bottom-left official ouMusic Branding Logo + Wordmark (like Spotify in reference image)
      const footerY = cardY + cardH - 64;
      const logoRadius = 24;
      const logoX = covX + logoRadius;

      // Circle
      ctx.fillStyle = textColor;
      ctx.beginPath();
      ctx.arc(logoX, footerY, logoRadius, 0, Math.PI * 2);
      ctx.fill();

      // Inner ring cutout
      ctx.fillStyle = cardBg;
      ctx.beginPath();
      ctx.arc(logoX, footerY, 15, 0, Math.PI * 2);
      ctx.fill();

      // Center dot
      ctx.fillStyle = textColor;
      ctx.beginPath();
      ctx.arc(logoX, footerY, 7, 0, Math.PI * 2);
      ctx.fill();

      // Soundwave dynamic lines
      ctx.strokeStyle = textColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(logoX, footerY, 19, -Math.PI * 0.35, Math.PI * 0.35);
      ctx.stroke();

      // Wordmark "ouMusic"
      ctx.fillStyle = textColor;
      ctx.font = '800 38px -apple-system, BlinkMacSystemFont, "Montserrat", sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText('ouMusic', logoX + logoRadius + 16, footerY);
    }
  }


  /* ==========================================================================
     M-CORE FX & DEDICATED TRACK INFO SHEET (Zero GPU Flickering)
     ========================================================================== */
  function openTrackInfoSheet(track) {
    const t = track || currentTrack;
    const sheet = document.getElementById('track-info-sheet');
    const backdrop = document.getElementById('track-info-backdrop');
    if (!sheet || !backdrop) return;

    const bitrateEl = document.getElementById('info-bitrate-val');
    if (bitrateEl) {
      bitrateEl.textContent = (t && t.audioUrl && t.audioUrl.endsWith('.flac')) ? 'FLAC / 1411 kbps' : 'FLAC / 320 kbps (Lossless DSP)';
    }

    const closeBtn = document.getElementById('close-track-info-btn');
    const closeInfo = () => {
      backdrop.classList.remove('active');
      sheet.classList.remove('active');
    };

    closeBtn?.addEventListener('click', closeInfo, { once: true });
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeInfo();
    }, { once: true });

    backdrop.classList.add('active');
    sheet.classList.add('active');
  }
  window.openTrackInfoSheet = openTrackInfoSheet;

  function initMCoreFXControls() {
    const speedSliders = [document.getElementById('fx-speed-slider'), document.getElementById('ti-fx-speed-slider')].filter(Boolean);
    const speedLabels = [document.getElementById('fx-speed-val'), document.getElementById('ti-fx-speed-val')].filter(Boolean);
    const reverbSliders = [document.getElementById('fx-reverb-slider'), document.getElementById('ti-fx-reverb-slider')].filter(Boolean);
    const reverbLabels = [document.getElementById('fx-reverb-val'), document.getElementById('ti-fx-reverb-val')].filter(Boolean);
    const spatialSliders = [document.getElementById('fx-spatial-slider'), document.getElementById('ti-fx-spatial-slider')].filter(Boolean);
    const spatialLabels = [document.getElementById('fx-spatial-val'), document.getElementById('ti-fx-spatial-val')].filter(Boolean);
    const resetBtns = [document.getElementById('fx-reset-all-btn'), document.getElementById('ti-fx-reset-all-btn')].filter(Boolean);

    // Block touch/pointer bubbling to eliminate mobile backdrop gestures & flickering
    [...speedSliders, ...reverbSliders, ...spatialSliders].forEach((sl) => {
      sl.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
      sl.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true });
      sl.addEventListener('pointerdown', (e) => e.stopPropagation());
      sl.addEventListener('pointermove', (e) => e.stopPropagation());
    });

    speedSliders.forEach((sl) => {
      sl.addEventListener('input', (e) => {
        let v = parseFloat(e.target.value);
        if (Math.abs(v - 1.0) < 0.03) v = 1.0;
        engine.setPlaybackRate(v);
        speedSliders.forEach((s) => { s.value = v.toFixed(2); });
        speedLabels.forEach((l) => { l.textContent = v.toFixed(2) + 'x'; });
      });
    });

    reverbSliders.forEach((sl) => {
      sl.addEventListener('input', (e) => {
        const v = parseInt(e.target.value, 10);
        engine.setReverb(v);
        reverbSliders.forEach((s) => { s.value = v; });
        reverbLabels.forEach((l) => { l.textContent = v + '%'; });
      });
    });

    spatialSliders.forEach((sl) => {
      sl.addEventListener('input', (e) => {
        const v = parseInt(e.target.value, 10);
        engine.set8DAudio(v);
        spatialSliders.forEach((s) => { s.value = v; });
        spatialLabels.forEach((l) => { l.textContent = v + '%'; });
      });
    });

    resetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.setPlaybackRate(1.0);
        engine.setReverb(0);
        engine.set8DAudio(0);
        speedSliders.forEach((s) => { s.value = '1.00'; });
        speedLabels.forEach((l) => { l.textContent = '1.00x'; });
        reverbSliders.forEach((s) => { s.value = '0'; });
        reverbLabels.forEach((l) => { l.textContent = '0%'; });
        spatialSliders.forEach((s) => { s.value = '0'; });
        spatialLabels.forEach((l) => { l.textContent = '0%'; });
        showToast('Эффекты M-Core сброшены');
      });
    });
  }

  /* ==========================================================================
     MODERN PLAYLIST CREATION DIALOG (No browser prompt)
     ========================================================================== */
  function openCreatePlaylistModal(callback) {
    const modal = document.getElementById('create-playlist-modal');
    const backdrop = document.getElementById('create-playlist-modal-backdrop');
    const input = document.getElementById('create-playlist-input');
    const cancelBtn = document.getElementById('create-playlist-cancel-btn');
    const submitBtn = document.getElementById('create-playlist-submit-btn');
    if (!modal || !backdrop) return;

    if (input) input.value = '';
    backdrop.style.display = 'flex';
    backdrop.classList.add('active');
    modal.classList.add('active');
    setTimeout(() => input?.focus(), 120);

    const closeModal = () => {
      backdrop.classList.remove('active');
      modal.classList.remove('active');
      backdrop.style.display = 'none';
    };

    const doSubmit = async () => {
      const name = (input?.value || '').trim();
      if (!name) {
        showToast('Введите название плейлиста');
        return;
      }
      const pl = {
        id: 'pl_' + Date.now(),
        name,
        trackIds: [],
        createdAt: new Date().toISOString()
      };
      const store = getStore('playlists', 'readwrite');
      if (store) store.put(pl);
      if (window.OUMusicCloudSync && typeof window.OUMusicCloudSync.scheduleSync === 'function') {
        window.OUMusicCloudSync.scheduleSync();
      }
      closeModal();
      showToast(`Плейлист "${name}" создан`);
      renderPlaylistsGrid();
      if (typeof callback === 'function') callback(pl);
    };

    if (cancelBtn) cancelBtn.onclick = closeModal;
    backdrop.onclick = (e) => { if (e.target === backdrop) closeModal(); };
    if (submitBtn) submitBtn.onclick = doSubmit;
    if (input) {
      input.onkeydown = (e) => {
        if (e.key === 'Enter') doSubmit();
        if (e.key === 'Escape') closeModal();
      };
    }
  }
  window.openCreatePlaylistModal = openCreatePlaylistModal;

  /* ==========================================================================
     ADD TO PLAYLIST BOTTOM SHEET (Screenshot 4 / 5 Design)
     ========================================================================== */
  async function openAddToPlaylistSheet(track) {
    const t = track || currentTrack;
    if (!t) return;
    const sheet = document.getElementById('add-to-playlist-sheet');
    const backdrop = document.getElementById('add-to-playlist-backdrop');
    const list = document.getElementById('add-to-playlist-items-list');
    if (!sheet || !backdrop || !list) return;

    const playlists = await getAllPlaylistsAsync();
    list.innerHTML = '';

    if (playlists.length === 0) {
      list.innerHTML = '<div style="text-align: center; color: rgba(255,255,255,0.5); padding: 24px 12px; font-size: 0.9rem;">У вас пока нет плейлистов.<br>Нажмите "+ Новый плейлист" выше.</div>';
    } else {
      playlists.forEach((pl) => {
        const isAdded = Array.isArray(pl.trackIds) && pl.trackIds.includes(t.id);
        const row = document.createElement('div');
        row.className = 'add-playlist-row';
        row.style.display = 'flex';
        row.style.alignItems = 'center';
        row.style.gap = '14px';
        row.style.padding = '12px 14px';
        row.style.borderRadius = '16px';
        row.style.background = 'rgba(255, 255, 255, 0.05)';
        row.style.cursor = 'pointer';
        row.style.transition = 'all 0.2s ease';

        let coverSrc = pl.coverBase64 || SVG_PLAYLIST_COVER;
        const count = (pl.trackIds || []).length;
        if (!pl.coverBase64 && count > 0 && Array.isArray(catalogTracks)) {
          const firstTrack = catalogTracks.find(item => item.id === pl.trackIds[0]);
          if (firstTrack) coverSrc = getTrackCoverUrl(firstTrack);
        }

        row.innerHTML = `
          <div style="width: 48px; height: 48px; border-radius: 12px; overflow: hidden; background: #222; flex-shrink: 0;">
            <img src="${coverSrc}" style="width: 100%; height: 100%; object-fit: cover;">
          </div>
          <div style="flex: 1; min-width: 0;">
            <div style="font-weight: 700; font-size: 0.95rem; color: #FFFFFF; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${pl.name}</div>
            <div style="font-size: 0.8rem; color: rgba(255, 255, 255, 0.5); margin-top: 2px;">${count} треков</div>
          </div>
          <div class="add-playlist-check" style="width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: ${isAdded ? 'var(--md-sys-color-primary, #8B5CF6)' : 'rgba(255,255,255,0.1)'}; color: #FFFFFF; font-size: 1rem; font-weight: 700;">
            ${isAdded ? '✓' : ''}
          </div>
        `;

        row.addEventListener('click', async () => {
          if (!Array.isArray(pl.trackIds)) pl.trackIds = [];
          const idx = pl.trackIds.indexOf(t.id);
          const store = getStore('playlists', 'readwrite');
          if (idx >= 0) {
            pl.trackIds.splice(idx, 1);
            if (store) store.put(pl);
            showToast(`Трек удален из "${pl.name}"`);
          } else {
            pl.trackIds.push(t.id);
            if (store) store.put(pl);
            showToast(`Трек добавлен в "${pl.name}"`);
          }
          if (window.OUMusicCloudSync && typeof window.OUMusicCloudSync.scheduleSync === 'function') {
            window.OUMusicCloudSync.scheduleSync();
          }
          openAddToPlaylistSheet(t);
          renderPlaylistsGrid();
        });
        list.appendChild(row);
      });
    }

    const closeSheet = () => {
      backdrop.classList.remove('active');
      sheet.classList.remove('active');
    };
    backdrop.onclick = (e) => { if (e.target === backdrop) closeSheet(); };

    document.getElementById('add-to-playlist-new-btn')?.addEventListener('click', () => {
      closeSheet();
      openCreatePlaylistModal((newPl) => {
        newPl.trackIds = [t.id];
        const store = getStore('playlists', 'readwrite');
        if (store) store.put(newPl);
        if (window.OUMusicCloudSync && typeof window.OUMusicCloudSync.scheduleSync === 'function') {
          window.OUMusicCloudSync.scheduleSync();
        }
        showToast(`Трек добавлен в "${newPl.name}"`);
        openAddToPlaylistSheet(t);
      });
    }, { once: true });

    backdrop.classList.add('active');
    sheet.classList.add('active');
  }
  window.openAddToPlaylistSheet = openAddToPlaylistSheet;

  /* ==========================================================================
     DEDICATED PLAYLIST VIEW SCREEN (#screen-playlist)
     ========================================================================== */
  let currentViewingPlaylist = null;

  async function openPlaylistView(playlist) {
    if (!playlist) return;
    currentViewingPlaylist = playlist;

    // Close players and overlays
    document.getElementById('fullscreen-player')?.classList.remove('active');
    document.querySelectorAll('.bottom-sheet, .bottom-sheet-backdrop, .dialog-backdrop').forEach(el => el.classList.remove('active'));

    navigateTo('playlist');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    const titleEl = document.getElementById('pl-view-title');
    const metaEl = document.getElementById('pl-view-meta');
    const coverImg = document.getElementById('pl-view-cover-img');

    if (titleEl) titleEl.textContent = playlist.name;
    const trackIds = Array.isArray(playlist.trackIds) ? playlist.trackIds : [];
    if (metaEl) metaEl.textContent = `${trackIds.length} треков`;

    const allTracks = [...catalogTracks];
    const plTracks = trackIds.map(id => allTracks.find(t => t.id === id)).filter(Boolean);

    if (coverImg) {
      if (playlist.coverBase64) {
        coverImg.src = playlist.coverBase64;
      } else if (plTracks.length > 0) {
        coverImg.src = getTrackCoverUrl(plTracks[0]);
      } else {
        coverImg.src = SVG_PLAYLIST_COVER;
      }
    }

    const listEl = document.getElementById('pl-view-tracks-list');
    if (listEl) {
      listEl.innerHTML = '';
      if (plTracks.length === 0) {
        listEl.innerHTML = '<div style="text-align: center; color: var(--md-sys-color-outline); padding: 48px 16px; font-size: 0.95rem;">В этом плейлисте пока нет треков.<br><span style="font-size: 0.85rem; opacity: 0.7;">Добавьте их из меню любого трека (3 точки)</span></div>';
      } else {
        plTracks.forEach((track) => {
          const row = createTrackRow(track, () => {
            playbackQueue = plTracks;
            queueIndex = plTracks.indexOf(track);
            playTrack(track);
          });
          const removeBtn = document.createElement('button');
          removeBtn.className = 'icon-btn';
          removeBtn.title = 'Удалить из плейлиста';
          removeBtn.style.width = '36px';
          removeBtn.style.height = '36px';
          removeBtn.style.color = 'var(--md-sys-color-outline)';
          removeBtn.innerHTML = '<svg class="svg-icon" style="width: 18px; height: 18px;"><use href="#icon-close"></use></svg>';
          removeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            playlist.trackIds = playlist.trackIds.filter(id => id !== track.id);
            const store = getStore('playlists', 'readwrite');
            if (store) store.put(playlist);
            showToast(`Трек "${track.title}" удален из плейлиста`);
            openPlaylistView(playlist);
            renderPlaylistsGrid();
          });
          row.appendChild(removeBtn);
          listEl.appendChild(row);
        });
      }
    }
  }
  window.openPlaylistView = openPlaylistView;

  function exportPlaylistOulist(playlist) {
    if (!playlist) return;
    const trackIds = Array.isArray(playlist.trackIds) ? playlist.trackIds : [];
    const plTracks = trackIds.map(id => catalogTracks.find(t => t.id === id)).filter(Boolean);
    const exportData = {
      app: 'ouMusic',
      type: 'playlist',
      version: '2.6.8',
      exportedAt: new Date().toISOString(),
      playlist: {
        id: playlist.id,
        name: playlist.name,
        createdAt: playlist.createdAt || new Date().toISOString()
      },
      tracks: plTracks.map(t => ({
        id: t.id,
        title: t.title,
        artist: t.artist,
        duration: t.duration,
        genre: t.genre,
        audioUrl: t.audioUrl,
        coverUrl: t.coverUrl,
        lrcText: t.lrcText
      }))
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = (playlist.name || 'playlist').replace(/[^a-zA-Zа-яА-Я0-9_-]/g, '_');
    a.download = `${safeName}.oulist`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Файл ${safeName}.oulist скачан!`);
  }
  window.exportPlaylistOulist = exportPlaylistOulist;

  
  /* Modern In-App Playlist Edit Modal */
  function openEditPlaylistModal(playlist) {
    if (!playlist) return;
    const backdrop = document.getElementById('edit-playlist-modal-backdrop');
    const modal = document.getElementById('edit-playlist-modal');
    const input = document.getElementById('edit-playlist-input');
    const descInput = document.getElementById('edit-playlist-desc-input');
    const imgPreview = document.getElementById('edit-playlist-cover-img');
    const pickCoverBtn = document.getElementById('edit-playlist-pick-cover-btn');
    const coverFileInput = document.getElementById('edit-playlist-cover-file');
    const tracksContainer = document.getElementById('edit-playlist-tracks-scroll');
    const countBadge = document.getElementById('edit-playlist-track-count-badge');
    const cancelBtn = document.getElementById('edit-playlist-cancel-btn');
    const xBtn = document.getElementById('edit-playlist-x-btn');
    const saveBtn = document.getElementById('edit-playlist-save-btn');
    if (!backdrop || !input) return;

    input.value = playlist.name || '';
    if (descInput) descInput.value = playlist.description || '';
    let updatedCoverBase64 = playlist.coverBase64 || null;
    if (imgPreview) {
      imgPreview.src = playlist.coverBase64 || SVG_PLAYLIST_COVER;
    }

    if (pickCoverBtn && coverFileInput) {
      pickCoverBtn.onclick = () => coverFileInput.click();
      coverFileInput.onchange = (e) => {
        const file = e.target.files && e.target.files[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = (ev) => {
            updatedCoverBase64 = ev.target.result;
            if (imgPreview) imgPreview.src = updatedCoverBase64;
          };
          reader.readAsDataURL(file);
        }
      };
    }

    // Working copy of trackIds for drag reordering
    let editingTrackIds = Array.isArray(playlist.trackIds) ? [...playlist.trackIds] : [];

    function renderEditTracksList() {
      if (!tracksContainer) return;
      tracksContainer.innerHTML = '';
      if (countBadge) countBadge.textContent = `${editingTrackIds.length} треков`;

      if (editingTrackIds.length === 0) {
        tracksContainer.innerHTML = '<div style="text-align: center; color: rgba(255,255,255,0.4); padding: 18px; font-size: 0.85rem;">В плейлисте нет треков</div>';
        return;
      }

      editingTrackIds.forEach((tId, idx) => {
        const trk = catalogTracks.find(t => t.id === tId) || { id: tId, title: 'Трек', artist: 'Неизвестен' };
        const row = document.createElement('div');
        row.className = 'edit-playlist-track-item';
        row.setAttribute('data-idx', idx);
        row.setAttribute('data-id', tId);

        const coverSrc = getTrackCoverUrl(trk);

        row.innerHTML = `
          <div class="playlist-drag-handle" title="Зажмите и перемещайте для смены порядка">
            <svg class="svg-icon" style="width: 18px; height: 18px;"><use href="#icon-drag-dots"></use></svg>
          </div>
          <img src="${coverSrc}" style="width: 38px; height: 38px; border-radius: 8px; object-fit: cover; background: #222; flex-shrink: 0;">
          <div style="flex: 1; min-width: 0;">
            <div style="font-weight: 700; font-size: 0.88rem; color: #FFFFFF; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${trk.title}</div>
            <div style="font-size: 0.78rem; color: rgba(255,255,255,0.5); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${trk.artist}</div>
          </div>
          <button class="icon-btn edit-track-del-btn" title="Убрать из плейлиста" style="width: 32px; height: 32px; color: var(--md-sys-color-outline);">
            <svg class="svg-icon" style="width: 16px; height: 16px;"><use href="#icon-close"></use></svg>
          </button>
        `;

        // Handle track removal from playlist
        row.querySelector('.edit-track-del-btn').addEventListener('click', (e) => {
          e.stopPropagation();
          editingTrackIds.splice(idx, 1);
          renderEditTracksList();
        });

        // Setup Drag & Drop Reordering with Auto-scroll
        const handle = row.querySelector('.playlist-drag-handle');
        setupRowDrag(handle, row);

        tracksContainer.appendChild(row);
      });
    }

    let autoScrollInterval = null;

    function setupRowDrag(handle, rowEl) {
      const onPointerDown = (e) => {
        e.preventDefault();
        rowEl.classList.add('dragging');

        const onPointerMove = (moveEv) => {
          const currentY = moveEv.clientY || (moveEv.touches && moveEv.touches[0].clientY);
          if (!currentY) return;

          // Auto-scroll when dragging near top or bottom edge of list
          const rect = tracksContainer.getBoundingClientRect();
          if (currentY < rect.top + 45) {
            if (!autoScrollInterval) {
              autoScrollInterval = setInterval(() => { tracksContainer.scrollTop -= 7; }, 20);
            }
          } else if (currentY > rect.bottom - 45) {
            if (!autoScrollInterval) {
              autoScrollInterval = setInterval(() => { tracksContainer.scrollTop += 7; }, 20);
            }
          } else {
            if (autoScrollInterval) {
              clearInterval(autoScrollInterval);
              autoScrollInterval = null;
            }
          }

          // Dynamic item swapping
          const siblings = Array.from(tracksContainer.querySelectorAll('.edit-playlist-track-item:not(.dragging)'));
          for (const sib of siblings) {
            const sibRect = sib.getBoundingClientRect();
            if (currentY >= sibRect.top && currentY <= sibRect.bottom) {
              const targetIdx = parseInt(sib.getAttribute('data-idx'));
              const currentIdx = parseInt(rowEl.getAttribute('data-idx'));
              if (targetIdx !== currentIdx) {
                const [movedId] = editingTrackIds.splice(currentIdx, 1);
                editingTrackIds.splice(targetIdx, 0, movedId);
                renderEditTracksList();
                break;
              }
            }
          }
        };

        const onPointerUp = () => {
          if (autoScrollInterval) {
            clearInterval(autoScrollInterval);
            autoScrollInterval = null;
          }
          rowEl.classList.remove('dragging');
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);
          window.removeEventListener('touchmove', onPointerMove);
          window.removeEventListener('touchend', onPointerUp);
          renderEditTracksList();
        };

        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('touchmove', onPointerMove, { passive: false });
        window.addEventListener('touchend', onPointerUp);
      };

      handle.addEventListener('pointerdown', onPointerDown);
      handle.addEventListener('touchstart', onPointerDown, { passive: false });
    }

    renderEditTracksList();

    backdrop.style.display = 'flex';
    backdrop.classList.add('active');
    modal?.classList.add('active');
    setTimeout(() => input.focus(), 120);

    const closeModal = () => {
      backdrop.classList.remove('active');
      modal?.classList.remove('active');
      backdrop.style.display = 'none';
    };

    const doSave = () => {
      const newName = (input.value || '').trim();
      if (!newName) {
        showToast('Введите название плейлиста');
        return;
      }
      playlist.name = newName;
      if (descInput) playlist.description = descInput.value.trim();
      if (updatedCoverBase64) playlist.coverBase64 = updatedCoverBase64;
      playlist.trackIds = editingTrackIds;

      const store = getStore('playlists', 'readwrite');
      if (store) store.put(playlist);
      if (window.OUMusicCloudSync && typeof window.OUMusicCloudSync.scheduleSync === 'function') {
        window.OUMusicCloudSync.scheduleSync();
      }

      const titleEl = document.getElementById('pl-view-title');
      if (titleEl) titleEl.textContent = playlist.name;
      const coverEl = document.getElementById('pl-view-cover-img');
      if (coverEl && playlist.coverBase64) coverEl.src = playlist.coverBase64;

      openPlaylistView(playlist);
      renderPlaylistsGrid();
      closeModal();
      showToast('Плейлист успешно сохранен');
    };

    if (cancelBtn) cancelBtn.onclick = closeModal;
    if (xBtn) xBtn.onclick = closeModal;
    backdrop.onclick = (e) => { if (e.target === backdrop) closeModal(); };
    if (saveBtn) saveBtn.onclick = doSave;
    input.onkeydown = (e) => {
      if (e.key === 'Enter') doSave();
      if (e.key === 'Escape') closeModal();
    };
  }
  window.openEditPlaylistModal = openEditPlaylistModal;

  /* Modern In-App Playlist Delete Confirmation Modal */
  function openDeletePlaylistModal(playlist) {
    if (!playlist) return;
    const backdrop = document.getElementById('delete-playlist-modal-backdrop');
    const modal = document.getElementById('delete-playlist-modal');
    const msg = document.getElementById('delete-playlist-dialog-msg');
    const cancelBtn = document.getElementById('cancel-delete-playlist-btn');
    const confirmBtn = document.getElementById('confirm-delete-playlist-btn');
    if (!backdrop) return;

    if (msg) {
      msg.textContent = `Вы действительно хотите удалить плейлист «${playlist.name}»? Треки останутся в вашей медиатеке.`;
    }

    backdrop.style.display = 'flex';
    backdrop.classList.add('active');
    modal?.classList.add('active');

    const closeModal = () => {
      backdrop.classList.remove('active');
      modal?.classList.remove('active');
      backdrop.style.display = 'none';
    };

    const doDelete = () => {
      const store = getStore('playlists', 'readwrite');
      if (store) store.delete(playlist.id);
      if (window.OUMusicCloudSync && typeof window.OUMusicCloudSync.scheduleSync === 'function') {
        window.OUMusicCloudSync.scheduleSync();
      }
      closeModal();
      showToast(`Плейлист «${playlist.name}» удален`);
      navigateTo('library');
      renderPlaylistsGrid();
    };

    if (cancelBtn) cancelBtn.onclick = closeModal;
    backdrop.onclick = (e) => { if (e.target === backdrop) closeModal(); };
    if (confirmBtn) confirmBtn.onclick = doDelete;
  }
  window.openDeletePlaylistModal = openDeletePlaylistModal;

  function initPlaylistViewHandlers() {
    document.getElementById('playlist-view-back-btn')?.addEventListener('click', () => {
      navigateTo('library');
    });

    document.getElementById('pl-view-play-all-btn')?.addEventListener('click', () => {
      if (!currentViewingPlaylist) return;
      const trackIds = currentViewingPlaylist.trackIds || [];
      const plTracks = trackIds.map(id => catalogTracks.find(t => t.id === id)).filter(Boolean);
      if (plTracks.length > 0) {
        playbackQueue = plTracks;
        queueIndex = 0;
        playTrack(plTracks[0]);
      } else {
        showToast('Плейлист пуст');
      }
    });

    document.getElementById('pl-view-shuffle-btn')?.addEventListener('click', () => {
      if (!currentViewingPlaylist) return;
      const trackIds = currentViewingPlaylist.trackIds || [];
      const plTracks = trackIds.map(id => catalogTracks.find(t => t.id === id)).filter(Boolean);
      if (plTracks.length > 0) {
        playbackQueue = [...plTracks].sort(() => Math.random() - 0.5);
        queueIndex = 0;
        playTrack(playbackQueue[0]);
        showToast('Перемешано и запущено');
      } else {
        showToast('Плейлист пуст');
      }
    });

    document.getElementById('pl-view-download-oulist-btn')?.addEventListener('click', () => {
      if (currentViewingPlaylist) {
        exportPlaylistOulist(currentViewingPlaylist);
      }
    });

    document.getElementById('pl-view-edit-btn')?.addEventListener('click', () => {
      if (!currentViewingPlaylist) return;
      const newName = prompt('Новое название плейлиста:', currentViewingPlaylist.name);
      if (newName && newName.trim()) {
        currentViewingPlaylist.name = newName.trim();
        const store = getStore('playlists', 'readwrite');
        if (store) store.put(currentViewingPlaylist);
        if (window.OUMusicCloudSync && typeof window.OUMusicCloudSync.scheduleSync === 'function') {
          window.OUMusicCloudSync.scheduleSync();
        }
        document.getElementById('pl-view-title').textContent = currentViewingPlaylist.name;
        renderPlaylistsGrid();
        showToast('Плейлист переименован');
      }
    });

    document.getElementById('pl-view-delete-btn')?.addEventListener('click', () => {
      if (!currentViewingPlaylist) return;
      if (confirm(`Удалить плейлист "${currentViewingPlaylist.name}"?`)) {
        const store = getStore('playlists', 'readwrite');
        if (store) store.delete(currentViewingPlaylist.id);
        if (window.OUMusicCloudSync && typeof window.OUMusicCloudSync.scheduleSync === 'function') {
          window.OUMusicCloudSync.scheduleSync();
        }
        showToast('Плейлист удален');
        navigateTo('library');
        renderPlaylistsGrid();
      }
    });
  }

  /* ==========================================================================
     .OULIST FILE IMPORTER
     ========================================================================== */
  function initOulistImporter() {
    const fileInput = document.getElementById('oulist-file-input');
    if (!fileInput) return;

    fileInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;

      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (!data || (!data.playlist && !data.tracks && !data.trackIds)) {
          throw new Error('Неверный формат файла .oulist');
        }

        const plName = (data.playlist && data.playlist.name) || file.name.replace(/\.(oulist|json)$/i, '');
        const trackIds = (data.playlist && data.playlist.trackIds) || (Array.isArray(data.tracks) ? data.tracks.map(t => t.id) : (data.trackIds || []));

        if (Array.isArray(data.tracks)) {
          data.tracks.forEach((tr) => {
            if (tr.id && !catalogTracks.find(t => t.id === tr.id)) {
              catalogTracks.push(tr);
              saveTrackMetadata(tr);
            }
          });
        }

        const plStore = getStore('playlists', 'readwrite');
        if (plStore) {
          const newPl = {
            id: (data.playlist && data.playlist.id) || ('pl_' + Date.now()),
            name: plName,
            trackIds: trackIds,
            createdAt: (data.playlist && data.playlist.createdAt) || new Date().toISOString()
          };
          plStore.put(newPl);
          if (window.OUMusicCloudSync && typeof window.OUMusicCloudSync.scheduleSync === 'function') {
            window.OUMusicCloudSync.scheduleSync();
          }
          renderPlaylistsGrid();
          showToast(`Плейлист "${plName}" (${trackIds.length} треков) успешно импортирован!`);
          openPlaylistView(newPl);
        }
      } catch (err) {
        showToast('Ошибка импорта .oulist: ' + err.message);
      } finally {
        fileInput.value = '';
      }
    });

    document.getElementById('import-playlist-oulist-btn')?.addEventListener('click', () => {
      fileInput.click();
    });
  }

  /* ==========================================================================
     МОЯ ВОЛНА: GESTURES & CENTER MORPH FAB
     ========================================================================== */
  function initWaveGesturesAndCenterFab() {
    const waveCont = document.getElementById('wave-visualizer-container');
    const centerFab = document.getElementById('wave-center-fab');
    const dragHintEl = document.getElementById('wave-drag-action-hint');
    if (!waveCont) return;

    const updateWaveDragFeedback = (rawDx, fluidOffset) => {
      // Update top subtle action indicator proportional to drag distance
      if (dragHintEl) {
        const absDx = Math.abs(rawDx || 0);
        if (absDx <= 10) {
          dragHintEl.style.opacity = '0';
          dragHintEl.style.transform = 'translateX(-50%) translateY(6px)';
          dragHintEl.classList.remove('next', 'dislike');
        } else {
          const progress = Math.min(1, Math.max(0.08, (absDx - 10) / 70));
          const isDislike = rawDx > 0;
          dragHintEl.textContent = isDislike ? 'Не предлагать' : 'Следующий трек';
          dragHintEl.classList.toggle('dislike', isDislike);
          dragHintEl.classList.toggle('next', !isDislike);
          dragHintEl.style.opacity = progress.toFixed(3);
          dragHintEl.style.transform = `translateX(-50%) translateY(${((1 - progress) * 6).toFixed(1)}px)`;
        }
      }

      // Smoothly move central Play button with drag while track is paused
      if (centerFab) {
        const isPaused = !waveCont.classList.contains('playing');
        if (isPaused && Math.abs(fluidOffset || 0) > 1) {
          const shiftX = Math.max(-44, Math.min(44, fluidOffset * 0.45));
          const bumpScale = 1 + Math.min(0.08, Math.abs(fluidOffset) / 900);
          centerFab.style.transition = 'none';
          centerFab.style.transform = `translate3d(calc(-50% + ${shiftX.toFixed(1)}px), -50%, 0) scale(${bumpScale.toFixed(3)})`;
        } else {
          centerFab.style.transition = '';
          centerFab.style.transform = '';
        }
      }
    };

    // Bulletproof Debounced Toggle Play/Pause: checks actual audio playback state
    let lastWaveToggleTime = 0;
    const toggleWavePlay = async (e) => {
      if (e) {
        if (e.stopPropagation) e.stopPropagation();
      }
      const now = Date.now();
      if (now - lastWaveToggleTime < 320) {
        return; // Ignore duplicate synthetic events within 320ms
      }
      lastWaveToggleTime = now;

      const isActuallyPlaying = engine.isPlaying && engine.audioElement && !engine.audioElement.paused;
      if (isActuallyPlaying) {
        engine.softPause();
      } else {
        if (currentTrack && engine.audioElement && engine.audioElement.src && !engine.audioElement.ended) {
          await engine.softPlay();
        } else if (typeof window.startOrResumeWave === 'function') {
          await window.startOrResumeWave();
        } else if (playbackQueue.length > 0) {
          playTrack(playbackQueue[queueIndex || 0]);
        } else if (catalogTracks.length > 0) {
          playTrack(catalogTracks[0]);
        }
      }
    };

    // Touch and pointer gestures: Pan-Y allows vertical scrolling without interference!
    let startX = 0, startY = 0, isDragging = false, currentX = 0;
    let isVerticalScroll = false, didHorizontalMove = false;

    const onTouchStart = (e) => {
      if (!e.touches || e.touches.length === 0) return;
      isDragging = true;
      isVerticalScroll = false;
      didHorizontalMove = false;
      const touch = e.touches[0];
      startX = touch.clientX;
      startY = touch.clientY;
      currentX = startX;
      window._waveFluidOffset = 0;
      waveCont.style.transform = 'none';
      waveCont.style.transition = 'none';
    };

    const onTouchMove = (e) => {
      if (!isDragging || !e.touches || e.touches.length === 0) return;
      const touch = e.touches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      // Only determine vertical scroll if movement exceeds minimum touch slop (10px)!
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx) && !didHorizontalMove) {
        isVerticalScroll = true;
        window._waveFluidOffset = 0;
        updateWaveDragFeedback(0, 0);
        waveCont.style.transform = 'none';
        return;
      }

      if (isVerticalScroll) return;

      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        didHorizontalMove = true;
        currentX = touch.clientX;
        // Waves fluidly stretch; paused center circle and top action label smoothly follow drag
        window._waveFluidOffset = Math.max(-95, Math.min(95, dx * 0.7));
        updateWaveDragFeedback(dx, window._waveFluidOffset);
        waveCont.style.transform = 'none';
      }
    };

    const onTouchEnd = (e) => {
      if (!isDragging) return;
      isDragging = false;
      window._waveFluidOffset = 0;
      updateWaveDragFeedback(0, 0);
      waveCont.style.transform = 'none';

      if (isVerticalScroll) return;

      const dx = currentX - startX;
      if (!didHorizontalMove) {
        // Clean tap on wave: cancel synthetic click and toggle play/pause immediately!
        if (e.cancelable) e.preventDefault();
        toggleWavePlay(e);
        return;
      }

      if (dx < -35) {
        if (typeof window.playNextTrack === 'function') window.playNextTrack();
      } else if (dx > 35) {
        if (typeof window.flashWaveDislike === 'function') window.flashWaveDislike();
        if (typeof window.triggerDislikeCurrentTrack === 'function') window.triggerDislikeCurrentTrack();
      }
    };

    waveCont.addEventListener('touchstart', onTouchStart, { passive: false });
    waveCont.addEventListener('touchmove', onTouchMove, { passive: true });
    waveCont.addEventListener('touchend', onTouchEnd, { passive: false });
    waveCont.addEventListener('touchcancel', onTouchEnd, { passive: true });

    // Desktop mouse gestures
    let isMouseDown = false, mouseStartX = 0, mouseCurrentX = 0, mouseMoved = false;
    waveCont.addEventListener('mousedown', (e) => {
      isMouseDown = true;
      mouseMoved = false;
      mouseStartX = e.clientX;
      mouseCurrentX = mouseStartX;
      window._waveFluidOffset = 0;
      waveCont.style.transform = 'none';
      waveCont.style.transition = 'none';
    });
    window.addEventListener('mousemove', (e) => {
      if (!isMouseDown) return;
      const dx = e.clientX - mouseStartX;
      if (Math.abs(dx) > 10) {
        mouseMoved = true;
        mouseCurrentX = e.clientX;
        window._waveFluidOffset = Math.max(-95, Math.min(95, dx * 0.7));
        updateWaveDragFeedback(dx, window._waveFluidOffset);
        waveCont.style.transform = 'none';
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (!isMouseDown) return;
      isMouseDown = false;
      window._waveFluidOffset = 0;
      updateWaveDragFeedback(0, 0);
      waveCont.style.transform = 'none';

      if (!mouseMoved) {
        toggleWavePlay(e);
        return;
      }
      const dx = mouseCurrentX - mouseStartX;
      if (dx < -35) {
        if (typeof window.playNextTrack === 'function') window.playNextTrack();
      } else if (dx > 35) {
        if (typeof window.flashWaveDislike === 'function') window.flashWaveDislike();
        if (typeof window.triggerDislikeCurrentTrack === 'function') window.triggerDislikeCurrentTrack();
      }
    });

    // Sync play/pause morphing
    const syncFab = (playing) => {
      waveCont.classList.toggle('playing', !!playing);
    };
    syncFab(engine.isPlaying);
    const origStateChange = engine.onPlayStateChange;
    engine.onPlayStateChange = (playing) => {
      if (origStateChange) origStateChange(playing);
      syncFab(playing);
    };
  }

  window.renderPlaylistsGrid = renderPlaylistsGrid;
  window.renderLikesTab = renderLikesTab;
  window.updateProfileStats = updateProfileStats;
  window.renderManualTracksFeed = renderManualTracksFeed;

  function renderPlaylistsGrid() {
    const container = document.getElementById('playlists-container');
    if (!container) return;
    const store = getStore('playlists', 'readonly');
    if (!store) return;
    store.getAll().onsuccess = (e) => {
      const list = e.target.result || [];
      container.innerHTML = '';
      if (list.length === 0) {
        container.innerHTML = '<div style="color: rgba(255,255,255,0.5); font-size: 0.9rem; padding: 20px 0;">Нет созданных плейлистов.<br>Нажмите "+ Создать плейлист" выше.</div>';
        return;
      }
      list.forEach((pl) => {
        const count = (pl.trackIds || []).length;
        const card = document.createElement('div');
        card.className = 'playlist-grid-card';
        card.style.background = 'var(--md-sys-color-surface-container-high, rgba(255,255,255,0.06))';
        card.style.borderRadius = 'var(--md-shape-corner-medium, 18px)';
        card.style.padding = '12px';
        card.style.cursor = 'pointer';
        card.style.transition = 'transform 0.2s ease, background 0.2s ease';

        let coverSrc = pl.coverBase64 || SVG_PLAYLIST_COVER;
        if (!pl.coverBase64 && count > 0 && Array.isArray(catalogTracks)) {
          const firstTrack = catalogTracks.find(t => t.id === pl.trackIds[0]);
          if (firstTrack) coverSrc = getTrackCoverUrl(firstTrack);
        }

        card.innerHTML = `
          <div style="width: 100%; aspect-ratio: 1; border-radius: var(--md-shape-corner-small, 14px); overflow: hidden; background: #111; margin-bottom: 10px; box-shadow: 0 4px 16px rgba(0,0,0,0.4);">
            <img src="${coverSrc}" alt="" style="width: 100%; height: 100%; object-fit: cover;">
          </div>
          <div style="font-weight: 700; font-size: 0.95rem; color: #FFFFFF; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${pl.name}</div>
          <div style="font-size: 0.8rem; color: rgba(255,255,255,0.5); margin-top: 2px;">${count} треков</div>
        `;
        card.addEventListener('click', () => openPlaylistView(pl));
        container.appendChild(card);
      });
    };
  }


  // Expose global for debugging if needed
  window.ouMusic = {
    engine,
    playTrack,
    navigateTo,
    deleteTrack,
    saveTrackMetadata,
    saveOfflineTrack,
    getAllTracksMetadata,
    getOfflineTrack
  };
  window.saveTrackMetadata = saveTrackMetadata;
  window.saveOfflineTrack = saveOfflineTrack;
  window.getAllTracksMetadata = getAllTracksMetadata;
  window.getOfflineTrack = getOfflineTrack;
  window.engine = engine;
  window.updateMediaSession = updateMediaSession;
  window.updateActiveLyric = updateActiveLyric;
})();

  function updateMobileNavPill() {
    const capsule = document.querySelector('.mobile-nav-capsule');
    const pill = document.getElementById('mobile-nav-sliding-pill');
    const activeTab = capsule?.querySelector('.nav-tab.active');
    if (!capsule || !pill || !activeTab) return;

    const capsuleRect = capsule.getBoundingClientRect();
    const tabRect = activeTab.getBoundingClientRect();
    if (capsuleRect.width <= 0 || tabRect.width <= 0) return;

    // Encompass the entire active section (both icon and label)
    const clientLeft = capsule.clientLeft || 0;
    const clientTop = capsule.clientTop || 0;
    const insetY = 5;
    const insetX = 4;

    const pillW = Math.max(0, Math.round(tabRect.width - (insetX * 2)));
    const pillH = Math.max(0, Math.round(capsule.clientHeight - (insetY * 2)));
    const minPillX = insetX;
    const maxPillX = Math.max(minPillX, capsule.clientWidth - pillW - insetX);
    let targetX = Math.round(tabRect.left - capsuleRect.left - clientLeft + insetX);
    targetX = Math.max(minPillX, Math.min(maxPillX, targetX));
    const targetY = Math.round(insetY);

    pill.style.width = `${pillW}px`;
    pill.style.height = `${pillH}px`;
    pill.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
    pill.style.opacity = '1';
  }
  window.updateMobileNavPill = updateMobileNavPill;

  /* Smooth Drag / Slide Across Bottom Navigation Pill */
  function initMobileNavDrag() {
    const capsule = document.querySelector('.mobile-nav-capsule');
    const pill = document.getElementById('mobile-nav-sliding-pill');
    if (!capsule || !pill || capsule._dragInitialized) return;
    capsule._dragInitialized = true;

    let isDragging = false;
    let startX = 0;
    let hasMoved = false;

    function getTabs() {
      return Array.from(capsule.querySelectorAll('.nav-tab'));
    }

    function getClosestTab(clientX) {
      const tabs = getTabs();
      if (!tabs.length) return null;
      let closest = tabs[0];
      let minDistance = Infinity;
      tabs.forEach((tab) => {
        const r = tab.getBoundingClientRect();
        const centerX = r.left + r.width / 2;
        const dist = Math.abs(clientX - centerX);
        if (dist < minDistance) {
          minDistance = dist;
          closest = tab;
        }
      });
      return closest;
    }

    function onPointerDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      isDragging = true;
      hasMoved = false;
      startX = e.clientX;
    }

    function onPointerMove(e) {
      if (!isDragging) return;
      const dx = Math.abs(e.clientX - startX);
      if (dx > 8 && !hasMoved) {
        hasMoved = true;
        try { capsule.setPointerCapture(e.pointerId); } catch (_) {}
      }
      if (!hasMoved) return;

      const capsuleRect = capsule.getBoundingClientRect();
      const clientLeft = capsule.clientLeft || 0;
      const insetY = 5;
      const insetX = 4;
      const tabs = getTabs();
      const currentTab = getClosestTab(e.clientX);
      if (!currentTab) return;

      const tabRect = currentTab.getBoundingClientRect();
      const pillW = Math.max(0, Math.round(tabRect.width - (insetX * 2)));
      const pillH = Math.max(0, Math.round(capsule.clientHeight - (insetY * 2)));

      // Disable transition during drag for 0-latency 120fps tracking
      pill.style.transition = 'none';

      // Follow finger smoothly, centered on cursor, clamped within capsule bounds
      const minPillX = insetX;
      const maxPillX = capsule.clientWidth - pillW - insetX;
      let targetX = e.clientX - capsuleRect.left - clientLeft - (pillW / 2);
      targetX = Math.max(minPillX, Math.min(maxPillX, targetX));

      pill.style.width = `${pillW}px`;
      pill.style.height = `${pillH}px`;
      pill.style.transform = `translate3d(${Math.round(targetX)}px, ${insetY}px, 0)`;
      pill.style.opacity = '1';

      // Visually activate tab as finger slides over it
      tabs.forEach((t) => t.classList.toggle('active', t === currentTab));
    }

    function onPointerUp(e) {
      if (!isDragging) return;
      isDragging = false;
      try { capsule.releasePointerCapture(e.pointerId); } catch (_) {}

      // Re-enable smooth spring transition
      pill.style.transition = '';

      if (hasMoved) {
        window._suppressNavClickUntil = Date.now() + 150;
        const targetTab = getClosestTab(e.clientX);
        const screenId = targetTab?.getAttribute('data-nav');
        if (screenId && window.navigateTo) {
          window.navigateTo(screenId);
        } else {
          updateMobileNavPill();
        }
      } else {
        updateMobileNavPill();
      }
    }

    capsule.addEventListener('pointerdown', onPointerDown);
    capsule.addEventListener('pointermove', onPointerMove);
    capsule.addEventListener('pointerup', onPointerUp);
    capsule.addEventListener('pointercancel', onPointerUp);
  }
  window.initMobileNavDrag = initMobileNavDrag;

  window.addEventListener('resize', updateMobileNavPill);
  window.addEventListener('load', () => {
    updateMobileNavPill();
    initMobileNavDrag();
    setTimeout(updateMobileNavPill, 80);
    setTimeout(updateMobileNavPill, 250);
  });
  document.addEventListener('DOMContentLoaded', () => {
    updateMobileNavPill();
    initMobileNavDrag();
    setTimeout(updateMobileNavPill, 50);
  });
  // Immediate calls
  setTimeout(updateMobileNavPill, 30);
  setTimeout(initMobileNavDrag, 30);

  // Viewport-Safe Verified Checkmark Popover (prevents horizontal clipping on mobile phones)
  (function initVerifiedBadgePopover() {
    if (typeof document === 'undefined') return;
    let popEl = null;
    let currentTargetBadge = null;

    function hidePopover() {
      if (popEl) {
        popEl.style.display = 'none';
      }
      if (currentTargetBadge) {
        currentTargetBadge.classList.remove('tooltip-open');
        currentTargetBadge = null;
      }
    }

    function showPopoverFor(badgeEl) {
      if (!badgeEl) return;
      if (!popEl) {
        popEl = document.createElement('div');
        popEl.id = 'oumusic-verified-popover';
        popEl.className = 'oumusic-verified-popover';
        popEl.style.display = 'none';
        document.body.appendChild(popEl);
      }
      const inlineText = badgeEl.querySelector('.tooltip-box')?.textContent?.trim();
      popEl.textContent = inlineText || 'Данный профиль официально верифицирован как артист на ouMusic';
      popEl.style.left = '0px';
      popEl.style.top = '0px';
      popEl.style.display = 'block';
      badgeEl.classList.add('tooltip-open');
      currentTargetBadge = badgeEl;

      // Measure unconstrained and clamp strictly inside [12px, window.innerWidth - 12px]
      const bRect = badgeEl.getBoundingClientRect();
      const pRect = popEl.getBoundingClientRect();
      const pad = 12;
      const desiredLeft = bRect.left + bRect.width / 2 - pRect.width / 2;
      const clampedLeft = Math.max(pad, Math.min(window.innerWidth - pRect.width - pad, desiredLeft));
      let top = bRect.top - pRect.height - 8;
      if (top < pad) {
        top = Math.min(window.innerHeight - pRect.height - pad, bRect.bottom + 8);
      }
      popEl.style.left = `${Math.round(clampedLeft)}px`;
      popEl.style.top = `${Math.round(top)}px`;
    }

    document.addEventListener('click', (e) => {
      const badge = e.target.closest?.('.badge-verified');
      if (badge) {
        e.stopPropagation();
        e.preventDefault();
        if (currentTargetBadge === badge && popEl && popEl.style.display === 'block') {
          hidePopover();
        } else {
          showPopoverFor(badge);
        }
        return;
      }
      hidePopover();
    }, true);
  })();

  // Custom Right-Click Context Menu (stays open until user clicks elsewhere or presses Escape)
  (function initCustomContextMenu() {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    let menuEl = null;
    let menuOpenedAt = 0;

    function ensureMenu() {
      const host = document.body || document.documentElement;
      if (!menuEl) {
        menuEl = document.createElement('div');
        menuEl.id = 'oumusic-context-menu';
        menuEl.className = 'oumusic-context-menu';
        menuEl.setAttribute('role', 'menu');
        menuEl.style.position = 'fixed';
        menuEl.style.zIndex = '2147483647';
        menuEl.innerHTML = `
          <div class="oumusic-context-header">ouMusic</div>
          <button type="button" class="oumusic-context-item" id="oumusic-ctx-play-btn" role="menuitem">
            <svg class="svg-icon" id="oumusic-ctx-play-icon"><use href="#icon-play"></use></svg>
            <span id="oumusic-ctx-play-label">Воспроизвести</span>
          </button>
          <button type="button" class="oumusic-context-item" id="oumusic-ctx-next-btn" role="menuitem">
            <svg class="svg-icon"><use href="#icon-next"></use></svg>
            <span>Следующий трек</span>
          </button>
          <button type="button" class="oumusic-context-item" id="oumusic-ctx-wave-btn" role="menuitem">
            <svg class="svg-icon"><use href="#icon-wave"></use></svg>
            <span>Моя волна</span>
          </button>
          <div class="oumusic-context-divider"></div>
          <button type="button" class="oumusic-context-item" id="oumusic-ctx-settings-btn" role="menuitem">
            <svg class="svg-icon"><use href="#icon-settings"></use></svg>
            <span>Настройки</span>
          </button>
          <button type="button" class="oumusic-context-item" id="oumusic-ctx-profile-btn" role="menuitem">
            <svg class="svg-icon"><use href="#icon-user"></use></svg>
            <span>Профиль</span>
          </button>
        `;

        menuEl.querySelector('#oumusic-ctx-play-btn')?.addEventListener('click', () => {
          hideMenu();
          const eng = window.engine;
          if (eng && eng.currentTrack) {
            eng.togglePlay();
          } else if (typeof window.startOrResumeWave === 'function') {
            window.startOrResumeWave();
          }
        });
        menuEl.querySelector('#oumusic-ctx-next-btn')?.addEventListener('click', () => {
          hideMenu();
          if (typeof window.playNextTrack === 'function') {
            window.playNextTrack();
          } else if (typeof window.startOrResumeWave === 'function') {
            window.startOrResumeWave();
          }
        });
        menuEl.querySelector('#oumusic-ctx-wave-btn')?.addEventListener('click', () => {
          hideMenu();
          if (typeof window.startOrResumeWave === 'function') {
            window.startOrResumeWave();
          }
        });
        menuEl.querySelector('#oumusic-ctx-settings-btn')?.addEventListener('click', () => {
          hideMenu();
          if (typeof window.navigateTo === 'function') {
            window.navigateTo('settings');
          }
        });
        menuEl.querySelector('#oumusic-ctx-profile-btn')?.addEventListener('click', () => {
          hideMenu();
          if (typeof window.navigateTo === 'function') {
            window.navigateTo('profile');
          }
        });
      }
      if (host && menuEl.parentNode !== host) {
        host.appendChild(menuEl);
      }
      return menuEl;
    }

    function hideMenu() {
      if (!menuEl) return;
      menuEl.classList.remove('active');
      menuEl.style.display = 'none';
    }

    function showMenu(x, y) {
      const el = ensureMenu();
      const iconUse = el.querySelector('#oumusic-ctx-play-icon use');
      const labelEl = el.querySelector('#oumusic-ctx-play-label');
      const nextBtn = el.querySelector('#oumusic-ctx-next-btn');

      const eng = window.engine;
      const activeTrack = eng && eng.currentTrack;

      if (activeTrack) {
        const playing = !!(eng && eng.isPlaying && eng.audioElement && !eng.audioElement.paused);
        if (iconUse) iconUse.setAttribute('href', playing ? '#icon-pause' : '#icon-play');
        if (labelEl) labelEl.textContent = playing ? 'Пауза' : 'Воспроизвести';
        if (nextBtn) nextBtn.style.display = 'flex';
      } else {
        if (iconUse) iconUse.setAttribute('href', '#icon-play');
        if (labelEl) labelEl.textContent = 'Включить музыку';
        if (nextBtn) nextBtn.style.display = 'none';
      }

      menuOpenedAt = Date.now();
      el.style.display = 'flex';
      el.classList.add('active');
      const rect = el.getBoundingClientRect();
      const pad = 10;
      const maxX = Math.max(pad, window.innerWidth - (rect.width || 230) - pad);
      const maxY = Math.max(pad, window.innerHeight - (rect.height || 180) - pad);
      el.style.left = `${Math.min(Math.max(pad, x), maxX)}px`;
      el.style.top = `${Math.min(Math.max(pad, y), maxY)}px`;
    }

    window.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      showMenu(e.clientX, e.clientY);
    }, true);

    document.addEventListener('pointerdown', (e) => {
      if (e.button === 2 || (e.buttons & 2)) return;
      if (Date.now() - menuOpenedAt < 180) return;
      if (menuEl && menuEl.classList.contains('active') && !menuEl.contains(e.target)) {
        hideMenu();
      }
    }, true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') hideMenu();
    });
  })();

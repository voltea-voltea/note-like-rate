(() => {
  const DAYS_CLASS = "note-elapsed-days";
  const LIKE_RATE_CLASS = "note-like-rate-badge";
  const VIEW_RATE_CLASS = "note-view-rate-badge";
  const BADGE_SELECTOR = `.${LIKE_RATE_CLASS}, .${VIEW_RATE_CLASS}, .${DAYS_CLASS}`;

  const parseNumber = (text) => {
    if (!text) return 0;
    const cleaned = text.replace(/,/g, "").match(/\d+/);
    return cleaned ? parseInt(cleaned[0], 10) : 0;
  };

  // バッジ要素を除いたセルの元テキストを取得
  function getCleanText(cell) {
    const clone = cell.cloneNode(true);
    clone.querySelectorAll(BADGE_SELECTOR).forEach((el) => el.remove());
    return clone.textContent || "";
  }

  // 画面上の「2026年3月18日」または「2026/03/18」から経過日数を計算
  function calcElapsedDaysFromText(text) {
    if (!text) return null;

    const jpMatch = text.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
    const slashMatch = text.match(/(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
    const match = jpMatch || slashMatch;
    if (!match) return null;

    const pubDate = new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3])
    );
    if (Number.isNaN(pubDate.getTime())) return null;

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffMs = today.getTime() - pubDate.getTime();
    return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
  }

  // 対象テーブル自身のヘッダーから列インデックスを取得
  function getColumnIndices(table) {
    const headerRow =
      table.querySelector("thead tr:last-child") ||
      table.querySelector("thead tr");
    if (!headerRow) {
      return { titleIdx: 0, impIdx: 1, viewIdx: 2, likeIdx: 3 };
    }

    const headers = Array.from(headerRow.querySelectorAll(":scope > th")).map(
      (th) => th.textContent.replace(/\s+/g, "").trim()
    );

    const titleIdx = headers.findIndex((h) => h.includes("タイトル"));
    const impIdx = headers.findIndex((h) => h.includes("インプレッション"));
    const viewIdx = headers.findIndex(
      (h) =>
        h === "ページビュー" ||
        h.includes("ページビュー") ||
        h.includes("ビュー")
    );
    const likeIdx = headers.findIndex(
      (h) => h === "スキ" || (h.includes("スキ") && !h.includes("率"))
    );

    return {
      titleIdx: titleIdx >= 0 ? titleIdx : 0,
      impIdx: impIdx >= 0 ? impIdx : 1,
      viewIdx: viewIdx >= 0 ? viewIdx : 2,
      likeIdx: likeIdx >= 0 ? likeIdx : 3,
    };
  }

  function applyColorTier(el, rate, yellowThreshold, pinkThreshold) {
    el.classList.remove("note-badge-yellow", "note-badge-pink");
    if (rate >= pinkThreshold) {
      el.classList.add("note-badge-pink");
    } else if (rate >= yellowThreshold) {
      el.classList.add("note-badge-yellow");
    }
  }

  function upsertBadge(cell, className, text, yellowThreshold, pinkThreshold, rate) {
    let badge = cell.querySelector(`.${className}`);
    if (!badge) {
      badge = document.createElement("span");
      badge.className = `note-metric-badge ${className}`;
      cell.appendChild(badge);
    }
    badge.textContent = text;
    applyColorTier(badge, rate, yellowThreshold, pinkThreshold);
  }

  let isProcessing = false;

  function processRows() {
    if (isProcessing) return;
    isProcessing = true;

    try {
      const tables = document.querySelectorAll("table");
      for (const table of tables) {
        const { titleIdx, impIdx, viewIdx, likeIdx } = getColumnIndices(table);
        const rows = table.querySelectorAll("tbody tr");

        for (const row of rows) {
          const cells = row.querySelectorAll(":scope > td");
          const maxIdx = Math.max(titleIdx, impIdx, viewIdx, likeIdx);
          if (cells.length <= maxIdx) continue;

          const titleCell = cells[titleIdx];
          const impCell = cells[impIdx];
          const viewCell = cells[viewIdx];
          const likeCell = cells[likeIdx];

          // 行全体の古いハイライトが残っていれば除去
          row.classList.remove("note-highlight-yellow", "note-highlight-pink");

          const impressions = parseNumber(getCleanText(impCell));
          const views = parseNumber(getCleanText(viewCell));
          const likes = parseNumber(getCleanText(likeCell));

          const viewRate = impressions > 0 ? (views / impressions) * 100 : 0;
          const likeRate = views > 0 ? (likes / views) * 100 : 0;

          // ビュー率バッジ（黄: 5%以上、ピンク: 10%以上）
          upsertBadge(
            viewCell,
            VIEW_RATE_CLASS,
            `ビュー率: ${viewRate.toFixed(1)}%`,
            5,
            10,
            viewRate
          );

          // スキ率バッジ（黄: 10%以上、ピンク: 20%以上）
          upsertBadge(
            likeCell,
            LIKE_RATE_CLASS,
            `スキ率: ${likeRate.toFixed(1)}%`,
            10,
            20,
            likeRate
          );

          // 公開日からの経過日数バッジ
          const days = calcElapsedDaysFromText(getCleanText(titleCell));
          if (days !== null) {
            let daysEl = titleCell.querySelector(`.${DAYS_CLASS}`);
            if (!daysEl) {
              daysEl = document.createElement("span");
              daysEl.className = DAYS_CLASS;
              titleCell.appendChild(daysEl);
            }
            daysEl.textContent = `${days}日前`;
          }
        }
      }
    } finally {
      isProcessing = false;
    }
  }

  let timer = null;
  const observer = new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(processRows, 250);
  });

  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }

  processRows();
})();
import Script from "next/script";

export default function Home() {
  return (
    <>
      <main id="app">
        <section id="title-screen" className="screen title-screen">
          <div className="title-cloud title-cloud-left" aria-hidden="true">
            ● ● ●
          </div>
          <div className="title-cloud title-cloud-right" aria-hidden="true">
            ● ●
          </div>

          <div className="hero">
            <p className="mini-label">A TINY ROLLING PUZZLE</p>
            <div className="hero-mark" aria-hidden="true">
              <span className="hero-face">
                <i />
                <i />
                <b>⌃</b>
              </span>
              <span className="hero-arrow">➜</span>
            </div>
            <h1>
              HEX
              <br />
              <span>DRIFT</span>
            </h1>
            <p className="hero-copy">
              ころころ転がして、
              <br />
              みんなを外へ連れ出そう。
            </p>
            <button id="start-game" className="big-button" type="button">
              <span>あそぶ</span>
              <b aria-hidden="true">→</b>
            </button>
            <p className="tech-note">RUST · TOKIO · CLOUDFLARE</p>
          </div>
        </section>

        <section id="stage-screen" className="screen stage-screen" hidden>
          <header className="page-header">
            <button
              className="round-button"
              data-go="title"
              type="button"
              aria-label="タイトルへ戻る"
            >
              ←
            </button>
            <div>
              <p className="mini-label">CHOOSE YOUR PATH</p>
              <h2>ステージをえらぶ</h2>
            </div>
            <div className="progress-pill">
              <span id="clear-count">0</span>
              <small>/ 20 CLEAR</small>
            </div>
          </header>

          <div id="stage-grid" className="stage-grid" aria-label="ステージ一覧" />

          <div className="stage-legend">
            <span>
              <i className="legend-dot cleared" />
              クリア
            </span>
            <span>
              <i className="legend-dot current" />
              未クリア
            </span>
          </div>
        </section>

        <section id="puzzle-screen" className="screen puzzle-screen" hidden>
          <header className="puzzle-header">
            <button
              className="round-button"
              data-go="stages"
              type="button"
              aria-label="ステージ選択へ戻る"
            >
              ←
            </button>
            <div className="puzzle-title">
              <p>
                STAGE <span id="level-number">01</span>
              </p>
              <h2 id="level-title">FIRST LIGHT</h2>
            </div>
            <button
              id="sound-toggle"
              className="sound-button"
              type="button"
              aria-label="効果音をオフにする"
              aria-pressed="true"
            >
              ♪
            </button>
            <button id="reset" className="reset-button" type="button">
              ↻ <span>やりなおす</span>
            </button>
          </header>

          <div className="puzzle-layout">
            <section className="board-card">
              <div className="status-row" aria-live="polite">
                <div>
                  <span>のこりタイル</span>
                  <strong id="tile-count">—</strong>
                </div>
                <div className="status-main">
                  <span>のこりアクション</span>
                  <strong>
                    <span id="move-count">—</span>
                    <small id="move-limit"> 回</small>
                  </strong>
                </div>
                <div>
                  <span>ベスト</span>
                  <strong id="best-score">—</strong>
                </div>
              </div>

              <div className="board-frame">
                <div id="board" className="board" aria-label="六角タイルのパズルボード" />
                <div id="loading" className="loading">
                  <span className="loading-face">• ᴗ •</span>
                  <p>ステージをつくっています…</p>
                </div>
                <div id="complete" className="complete" hidden>
                  <div className="confetti" aria-hidden="true">
                    ✦　●　✦
                  </div>
                  <span className="complete-mark" aria-hidden="true">
                    ✓
                  </span>
                  <p>STAGE CLEAR!</p>
                  <h2>みんな出られた！</h2>
                  <p id="complete-score" />
                  <div className="complete-actions">
                    <button id="stage-list" className="soft-button" type="button">
                      ステージ一覧
                    </button>
                    <button id="next-level" className="big-button small" type="button">
                      <span>つぎへ</span>
                      <b>→</b>
                    </button>
                  </div>
                </div>
                <div id="game-over" className="game-over" hidden>
                  <span className="game-over-mark" aria-hidden="true">
                    ↻
                  </span>
                  <p>ACTIONS OVER</p>
                  <h2>もう一回いこう！</h2>
                  <p>タイルを流す順番を変えると、きっと抜けられます。</p>
                  <button id="retry-level" className="big-button small" type="button">
                    <span>もう一度</span>
                    <b>→</b>
                  </button>
                </div>
              </div>

              <p id="message" className="message" aria-live="polite">
                タイルをタップしてみよう！
              </p>
              <button id="undo" className="undo-button" type="button" disabled>
                ← ひとつ戻す
              </button>
            </section>
          </div>
        </section>
      </main>
      <Script type="module" src="/app.js?v=23" strategy="afterInteractive" />
    </>
  );
}

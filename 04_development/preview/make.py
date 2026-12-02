import sys
p=sys.argv[1]
js=open(p+"dist/app.js").read().replace("</script","<\\/script")
css=open(p+"dist/app.css").read()
html="""<title>기본 템플릿 목업</title>
<style>
"""+css+"""
/* 미리보기 전용: 데스크톱 기준 화면을 그대로 보여주고, 좁은 화면에서는 영역 안에서 좌우로 밀어서 본다 */
:root { color-scheme: light; }
html, body { min-width: 0 !important; background: var(--color-bg); }
#scroller { overflow-x: auto; -webkit-overflow-scrolling: touch; }
#app:has(.AppShell_shell) { min-width: 1280px; }
#preview-note { position: fixed; left: 12px; right: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); z-index: 1000;
  background: #1f2933; color: #fff; padding: 10px 14px; border-radius: 6px; font-size: 13px; }
</style>
<div id="scroller"><div id="app"></div></div>
<div id="preview-note" hidden></div>
<script>
"""+js+"""
</script>
"""
open(p+"out/basic-template-mockup.html","w").write(html); print(len(html))

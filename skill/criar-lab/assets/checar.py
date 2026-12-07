#!/usr/bin/env python3
"""Smoke check visual das 7 telas em mobile/desktop. Não substitui testes de prova prática."""
import asyncio
import json
import os
import sys
from urllib.parse import urlparse
from playwright.async_api import async_playwright

if len(sys.argv) < 3:
    raise SystemExit("Uso: python3 assets/checar.py <url-base> <pasta-de-saida>")

base_url = sys.argv[1].rstrip("/")
out_dir = sys.argv[2]
os.makedirs(out_dir, exist_ok=True)
origin = f"{urlparse(base_url).scheme}://{urlparse(base_url).netloc}"
screens = ["inicio", "contexto", "passos", "lab", "cenarios", "tutor", "progresso"]
viewports = [(390, 844, "mobile"), (1280, 860, "desktop")]

async def main():
    failures = []
    diagnostics = []
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for width, height, label in viewports:
            page = await browser.new_page(viewport={"width": width, "height": height})
            page.on("console", lambda msg: failures.append("console: " + msg.text) if msg.type == "error" else None)
            page.on("pageerror", lambda err: failures.append("pageerror: " + str(err)))
            page.on(
                "requestfailed",
                lambda req: failures.append("requestfailed: " + req.url + " :: " + str(req.failure))
                if req.url.startswith(origin) else None
            )
            page.on(
                "response",
                lambda res: failures.append(f"HTTP {res.status}: {res.url}")
                if res.status >= 400 and res.url.startswith(origin) else None
            )

            for screen in screens:
                await page.goto(f"{base_url}/#{screen}", wait_until="domcontentloaded", timeout=45000)
                await page.wait_for_selector("#view", timeout=15000)
                await page.wait_for_function(
                    "() => document.querySelectorAll('.tab').length === 7 && document.querySelector('#view').innerText.trim().length > 0",
                    timeout=15000
                )
                await page.wait_for_timeout(500)

                state = await page.evaluate("""() => {
                    const dock = document.querySelector('#dock');
                    const stage = document.querySelector('#stagewrap');
                    const view = document.querySelector('#view');
                    const tabs = [...document.querySelectorAll('.tab')];
                    return {
                        hash: location.hash.slice(1),
                        tabs: tabs.length,
                        activeTab: document.querySelector('.tab.cur')?.dataset.s || null,
                        viewTextLength: (view?.innerText || '').trim().length,
                        viewportWidth: innerWidth,
                        documentWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
                        dockOutsideStage: !!dock && !!stage && !stage.contains(dock),
                        stageExists: !!stage
                    };
                }""")

                issues = []
                if state["hash"] != screen: issues.append("rota/hash incorreto")
                if state["tabs"] != 7: issues.append("quantidade de abas diferente de 7")
                if state["activeTab"] != screen: issues.append("aba ativa divergente")
                if state["viewTextLength"] < 5: issues.append("tela sem conteúdo")
                if state["documentWidth"] > state["viewportWidth"] + 1: issues.append("overflow horizontal")
                if not state["dockOutsideStage"]: issues.append("dock ausente ou dentro do palco")
                if issues:
                    failures.append(f"{label}/{screen}: " + ", ".join(issues))
                diagnostics.append({"viewport": label, "screen": screen, **state, "issues": issues})
                await page.screenshot(
                    path=os.path.join(out_dir, f"{label}-{screen}.png"),
                    full_page=True
                )
            await page.close()
        await browser.close()

    report = {"screens_checked": len(diagnostics), "failures": failures, "screens": diagnostics}
    report_path = os.path.join(out_dir, "report.json")
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)

    print(json.dumps(report, ensure_ascii=False, indent=2))
    if failures:
        raise SystemExit(1)

if __name__ == "__main__":
    asyncio.run(main())

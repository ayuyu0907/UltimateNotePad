"""Run with the disposable browser fixture at port 3001."""
import os
import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    context = browser.new_context(locale="ja-JP")
    page = context.new_page()
    root = "http://127.0.0.1:3001"
    page.goto(root)
    page.fill("[name=username]", "tester")
    page.fill("[name=password]", "test-password-123")
    page.click("button[type=submit]")
    page.wait_for_selector(".home-header")
    extra = context.new_page()
    extra.goto(root + "/home")
    expect(extra.locator(".home-header h1")).to_have_text("今日のワークスペース")
    page.click("#settings-open")
    page.select_option("#language","en")
    page.keyboard.press("Escape")
    for tab in (page, extra):
        expect(tab.locator(".home-header h1")).to_have_text("Your workspace today")
        expect(tab.locator(".home-overview")).to_contain_text("Recent notes")
        expect(tab.locator(".home-tool-links")).to_contain_text("Scratchpad")
        expect(tab.locator("html")).to_have_attribute("lang", "en")
        expect(tab.locator("#home-screen")).not_to_contain_text(re.compile(r"[ぁ-んァ-ン一-龥]"))
    if os.getenv("SHOTS"):
        extra.screenshot(path=Path(os.environ["SHOTS"]) / "web-home-en.png")
    extra.reload()
    expect(extra.locator(".home-header h1")).to_have_text("Your workspace today")
    extra.goto(root + "/home/")
    expect(extra.locator(".home-agenda")).to_contain_text("No tasks today")
    extra.goto(root + "/home?from=bookmark")
    expect(extra.locator(".home-header h1")).to_have_text("Your workspace today")
    extra.click("#settings-open")
    extra.select_option("#language","ja")
    expect(page.locator(".home-header h1")).to_have_text("今日のワークスペース")
    print("PASS /, /home, /home/, Japanese OS, language change, multiple tabs, reload")
    browser.close()

import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { BACKGROUND_CONTEXT as ctx } from '@earendil-works/pi-roam/v1'
import { makeWorkspace, Things } from '@earendil-works/pi-roam/v1/server'
import { SessionWorkspace } from '@earendil-works/pi-roam/v1/sessions'
import { DESKTOP, openPage, owner } from '@earendil-works/pi-roam/v1/testing'

test('desktop text is readable and follows Pi zoom', async t => {
  const page = await openPage({
    plugins: [fileURLToPath(new URL('..', import.meta.url))],
    as: owner, viewport: DESKTOP, ownServer: 'reading size',
  }, ctx)
  t.after(() => page.close(ctx))
  const { browser: b, server } = page
  const title = 'Update the plugin configuration and test the new sidebar'
  const pi = await server.host.root(async root => {
    const things = await root.get(Things, {})
    const workspace = await things.pi({}, root)
    await makeWorkspace(things, SessionWorkspace, {
      workspace, name: title, input: {}, by: { kind: 'person', person: page.as.person },
    }, root)
    return workspace
  }, ctx)
  await page.open(`/w/${pi}?app=pi.coding.app`)
  assert.deepEqual(server.errors, [])
  await b.click('[data-coding-item-of="session"] a')
  const editor = '[data-coding-session] [data-composer-field] [contenteditable=true]'
  await b.type(editor, 'Draft with descenders: gyp')
  const measure = () => b.evaluate(`(() => {
    const size = sel => parseFloat(getComputedStyle(document.querySelector(sel)).fontSize)
    return [size('${editor}'), size('[data-coding-rail] [data-coding-row-name]')]
  })()`)
  assert.deepEqual(await measure(), [19, 16])
  const rail = await b.evaluate(`(() => {
    const sidebar = document.querySelector('[data-coding-sidebar]')
    const row = sidebar.querySelector('[data-coding-row][aria-current=page]').parentElement
    const bounds = sidebar.getBoundingClientRect()
    const item = row.getBoundingClientRect()
    return {
      inset: bounds.left - sidebar.parentElement.getBoundingClientRect().left,
      corners: [sidebar, row].map(el => getComputedStyle(el).borderTopLeftRadius),
      shadow: getComputedStyle(sidebar).boxShadow,
      fullWidth: Math.abs(item.width - sidebar.clientWidth) <= 1,
      marked: getComputedStyle(row).boxShadow.includes('inset'),
    }
  })()`)
  assert.deepEqual(rail, {
    inset: 0, corners: ['0px', '0px'], shadow: 'none', fullWidth: true, marked: true,
  })
  // Check the rendered accent, not just the declared theme tokens.
  for (const [scheme, edge] of [['light', 'rgb(0, 133, 122)'], ['dark', 'rgb(47, 226, 197)']]) {
    const accent = await b.evaluate(`(() => {
      document.documentElement.dataset.colorScheme = '${scheme}'
      const row = document.querySelector('[data-coding-row][aria-current=page]').parentElement
      const composer = document.querySelector('[data-composer-field]')
      return [getComputedStyle(composer).borderTopColor, getComputedStyle(row).boxShadow]
    })()`)
    assert.equal(accent[0], edge)
    assert.ok(accent[1].includes(edge))
  }
  await b.evaluate("document.documentElement.style.setProperty('font-size', '20px', 'important')")
  assert.deepEqual(await measure(), [23.75, 20])
  // Enter keyboard modality after the pointer click. Programmatic focus alone
  // doesn't activate Chromium's :focus-visible or the keyboard tooltip.
  await b.escape()
  await b.evaluate(`document.querySelector('[data-coding-row][aria-current=page]').focus()`)
  assert.equal(await b.evaluate(`!!document.querySelector('[data-coding-row]:focus-visible')`), true)
  await b.wait(`!!document.querySelector('[data-maui-tip-popup]')`)
  assert.equal(await b.text('[data-maui-tip-popup]'), title)
  await b.escape()
  await b.wait(`!document.querySelector('[data-maui-tip-popup]')`)
  assert.deepEqual(b.errors, [])
  assert.deepEqual(server.errors, [])
})

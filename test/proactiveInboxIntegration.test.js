// test/proactiveInboxIntegration.test.js
//
// 集成守卫：防止 merge 冲突解决再次丢掉 main.js 里的 proactiveInbox.init。
// ----------------------------------------------------------------
// 背景：2026-09-04 upstream merge（schema 渲染与值语义合一）把 init 块从
// main.js 冲突解决中静默删除，导致 agent_proactive_message 收到后
// resolveAgentIdByName 因 deps 未初始化恒返回 null，悄悄话话题断联。
// Electron 主进程无法单测加载，静态断言是此类「fork 特性被 merge 吃掉」
// 失败模式的唯一可执行 seam；模块行为本身由 proactiveInbox.test.js 覆盖。

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const MAIN_JS = path.join(__dirname, '..', 'main.js');

test('main.js must initialize proactiveInbox (fork feature guard)', () => {
    const src = fs.readFileSync(MAIN_JS, 'utf8');
    assert.match(
        src,
        /proactiveInbox\.init\(\{/,
        'main.js 缺少 proactiveInbox.init({...}) 调用——心跳主动消息将无法落入悄悄话话题' +
        '（上次丢失：2026-09-04 merge 5853d664，冲突解决时被上游侧覆盖）'
    );
});

test('main.js proactiveInbox notify callback must keep OS toast wiring (批7-E guard)', () => {
    const src = fs.readFileSync(MAIN_JS, 'utf8');
    // init 块的 notify 回调是 osNotifyProactive 的唯一调用点；
    // osNotifyProactive 定义一次 + init 回调调用一次，至少应出现 2 次。
    const callSites = src.match(/osNotifyProactive\(/g) || [];
    assert.ok(
        callSites.length >= 2,
        `osNotifyProactive 调用点不足（当前 ${callSites.length} 处）——` +
        'proactiveInbox init 的 notify 回调丢了 OS toast 接线'
    );
});

test('main.js must advance proactive cursor on delivery (诈尸守卫 2026-09-10)', () => {
    const src = fs.readFileSync(MAIN_JS, 'utf8');
    assert.match(
        src,
        /function advanceProactiveCursor\(/,
        'main.js 缺少 advanceProactiveCursor 游标推进收口——实时收到的主动消息滞留 lastSeq 之外，' +
        '重启后 pending 补发会把手动删除的悄悄话消息复活（2026-09-10 诈尸事故：runId 去重凭据随删除消失）'
    );
    const fn = src.match(/async function handleProactiveMessage\(payload\) \{[\s\S]*?\n    \}/);
    assert.ok(fn, 'handleProactiveMessage 结构变化，诈尸守卫需同步更新');
    assert.match(
        fn[0],
        /advanceProactiveCursor\(/,
        'handleProactiveMessage 成功路径未回推 seq 游标（seq 回声断链）——已删消息会在重启补发时复活'
    );
    assert.match(
        src,
        /seq: e\.seq, notifyLevel: e\.notifyLevel/,
        'fetchPendingProactiveMessages 未透传账本条目的 seq/notifyLevel——游标即时推进与批7-E「补发不降级」断链'
    );
});

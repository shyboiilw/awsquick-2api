#!/usr/bin/env node
// 管理账号下的自定义 Agent（把工具授权写进 Agent 自身指令）。
//   node bin/agent.mjs list
//   node bin/agent.mjs create
//   node bin/agent.mjs use <agentId>
//   node bin/agent.mjs clear
import fs from 'node:fs'
import path from 'node:path'
import { listAgents, createBridgeAgent, BRIDGE_NAME } from '../lib/agents.mjs'

const DATA = process.env.DATA_DIR || path.resolve(process.cwd(), '../../data')
const SESS = path.join(DATA, 'oauth', 'oauth-sessions.json')
const OUT = path.join(DATA, 'agents.json')

function session() {
  const store = JSON.parse(fs.readFileSync(SESS, 'utf8'))
  const s = Object.values(store.accounts || {}).find((x) => x && x.ws_host && x.jwt)
  if (!s) throw new Error('没有可用会话，先授权一个账号')
  return { wsHost: s.ws_host, jwt: s.jwt, email: s.email || '' }
}

function readState() {
  try { return JSON.parse(fs.readFileSync(OUT, 'utf8')) } catch { return {} }
}
function writeState(o) { fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(o, null, 2)) }

const [cmd, arg] = process.argv.slice(2)
const ses = session()

if (cmd === 'list') {
  const agents = await listAgents(ses)
  console.log(`账号 ${ses.email || ''}`)
  for (const a of agents) console.log(` ${a.isSystem ? '·' : '*'} ${a.name}  ${a.id}`)
  const cur = readState().agentId
  if (cur) console.log(`\n当前绑定：${cur}`)
} else if (cmd === 'create') {
  const r = await createBridgeAgent(ses)
  writeState({ agentId: r.id, name: r.name, email: ses.email, ts: Date.now() })
  console.log('已创建并绑定:', r.id, r.name)
} else if (cmd === 'use') {
  if (!arg) throw new Error('用法: node bin/agent.mjs use <agentId>')
  writeState({ agentId: arg, email: ses.email, ts: Date.now() })
  console.log('已绑定:', arg)
} else if (cmd === 'clear') {
  writeState({})
  console.log('已解除绑定（回到系统 Agent）')
} else {
  console.log('用法: node bin/agent.mjs list|create|use <id>|clear')
}
process.exit(0)

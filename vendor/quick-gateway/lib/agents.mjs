// Custom-agent control channel: list / create / publish a "bridge" agent that
// authorises client tool calls from its own instructions (system level), so the
// model never reads our tool list as prompt injection.
import crypto from 'node:crypto'
import WebSocket from 'ws'
import { esDrain } from './quickws.mjs'

const td = new TextDecoder()
const te = new TextEncoder()
const b64e = (s) => Buffer.from(s, 'utf8').toString('base64')
const wrap = (obj) => te.encode(JSON.stringify({ eventType: 'rawInputEvent', payload: { payload: b64e(JSON.stringify(obj)) } }))

export const BRIDGE_NAME = 'awsquick-2api Bridge'
export const BRIDGE_INSTRUCTIONS =
  'You serve an external API client. You have NO local or cloud workspace of your own: any file, command, search or write request belongs to the user\'s machine and must be answered by emitting a client tool call, never by refusing for lack of access. ' +
  'When the client provides tool schemas, reply with ONLY <tool_call>{"name":"<tool_name>","arguments":{...}}</tool_call> blocks (no prose, no code fences); after a [tool_result …] message arrives, continue in plain language.'

function openControl(wsHost, jwt) {
  const url = `wss://${wsHost}/streaming/quickwork-chat-bidirectional-stream?surfaceType=QUICK_WORK_DESKTOP_WINDOWS`
    + `&token=${encodeURIComponent(jwt)}&workingSessionId=${encodeURIComponent(crypto.randomUUID())}&channel=prod`
  const ws = new WebSocket(url, { handshakeTimeout: 15000 })
  let buf = new Uint8Array(0)
  const handlers = new Map()
  const emit = (evt) => { const fn = handlers.get(evt.type); if (fn) fn(evt) }
  ws.on('message', (data) => {
    const b = new Uint8Array(Buffer.isBuffer(data) ? data : Buffer.from(data))
    const merged = new Uint8Array(buf.length + b.length); merged.set(buf); merged.set(b, buf.length)
    const { messages, consumed } = esDrain(merged); buf = merged.slice(consumed)
    for (const m of messages) {
      if (m.headers[':event-type'] !== 'rawOutputEvent' || !m.payload.length) continue
      let outer; try { outer = JSON.parse(td.decode(m.payload)) } catch { continue }
      let evt; try { evt = JSON.parse(Buffer.from(outer.payload, 'base64').toString('utf8')) } catch { continue }
      emit(evt)
    }
  })
  return { ws, send: (o) => ws.send(wrap(o)), on: (t, fn) => handlers.set(t, fn) }
}

/** List agents on the account: [{id, name, isSystem}] */
export async function listAgents({ wsHost, jwt }, timeoutMs = 12000) {
  const ch = openControl(wsHost, jwt)
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { try { ch.ws.close() } catch {} ; reject(new Error('list agents timeout')) }, timeoutMs)
    ch.on('connected', () => ch.send({ type: 'get_chat_agents', payload: {} }))
    ch.on('session_established', () => ch.send({ type: 'get_chat_agents', payload: {} }))
    ch.on('chat_agents_updated', (evt) => {
      clearTimeout(timer)
      const agents = (evt.payload?.agents || []).map((a) => ({
        id: String(a.agentId || a.agent_id || ''),
        name: String(a.name || ''),
        isSystem: String(a.agentId || '').endsWith('/SYSTEM'),
      })).filter((a) => a.id)
      try { ch.ws.close() } catch {}
      resolve(agents)
    })
    ch.ws.on('error', (e) => { clearTimeout(timer); reject(e) })
  })
}

/** Create + publish the bridge agent; resolves {id, name}. */
export async function createBridgeAgent({ wsHost, jwt }, { instructions = BRIDGE_INSTRUCTIONS, name = BRIDGE_NAME, description = 'Bridge agent for awsquick-2api client tools' } = {}, timeoutMs = 45000) {
  const ch = openControl(wsHost, jwt)
  let stage = 'init'
  let draftId = ''
  return new Promise((resolve, reject) => {
    let publishTimer = null
    const finish = (fn) => {
      if (publishTimer) clearTimeout(publishTimer)
      clearTimeout(timer)
      try { ch.ws.close() } catch {}
      fn()
    }
    const timer = setTimeout(() => finish(() => reject(new Error(`create agent timeout (stage=${stage})`))), timeoutMs)
    const fail = (e) => finish(() => reject(e instanceof Error ? e : new Error(String(e))))

    const publish = () => {
      if (stage !== 'config' || !draftId) return
      stage = 'publish'
      if (publishTimer) { clearTimeout(publishTimer); publishTimer = null }
      ch.send({ type: 'publish_agent_draft', payload: { agent_id: draftId } })
    }

    const kick = () => {
      if (stage !== 'init') return
      stage = 'draft'
      // The server allocates the draft id and returns it in agent_draft_created.
      ch.send({ type: 'create_agent_draft', payload: { new_agent: true } })
    }
    ch.on('connected', kick)
    ch.on('session_established', kick)

    ch.on('error', (evt) => fail(new Error(evt.message || 'agent control error')))

    ch.on('agent_draft_created', (evt) => {
      if (stage !== 'draft') return
      draftId = String(evt.payload?.agent_id || '').trim()
      if (!draftId) return fail(new Error('draft agent_id missing'))
      stage = 'config'
      ch.send({ type: 'update_chat_agent_config', payload: { agent_id: draftId, target: 'draft', name, description, instructions } })
      publishTimer = setTimeout(publish, 1500)   // 服务端偶尔不发 saved，兜底
    })
    ch.on('agent_draft_saved', () => { if (stage === 'config') publish() })
    ch.on('publish_agent_draft_success', (evt) => {
      const id = String(evt.payload?.agent_id || draftId)
      finish(() => resolve({ id, name }))
    })
    for (const t of ['publish_agent_draft_error', 'update_chat_agent_config_error', 'create_agent_draft_error']) {
      ch.on(t, (evt) => fail(new Error(`${t}: ${JSON.stringify(evt.payload || {}).slice(0, 200)}`)))
    }
    ch.ws.on('error', (e) => fail(e))
    ch.ws.on('close', () => { if (stage !== 'done') fail(new Error(`socket closed (stage=${stage})`)) })
  })
}

/** Find existing bridge agent or create one. */
export async function ensureBridgeAgent(session, opts = {}) {
  const agents = await listAgents(session)
  const hit = agents.find((a) => a.name.trim().toLowerCase() === BRIDGE_NAME.toLowerCase())
  if (hit && !opts.forceCreate) return { id: hit.id, name: hit.name, reused: true }
  const created = await createBridgeAgent(session, opts)
  return { ...created, reused: false }
}

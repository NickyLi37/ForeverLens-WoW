import { currentLocale, hostError, t } from './locale.ts'
import { useMemo, useEffect, useRef, useState } from 'react'
import { Settings2, ShieldCheck, Send, LoaderCircle, Sparkles, ArrowLeft } from 'lucide-react'
import type { Replay } from './Battle.tsx'
import { clock, fightName } from './analysis.ts'
import { Modal } from './Details.tsx'
import type { Query } from './finder.ts'
import { tips, evidence } from './evidence.ts'
const starters = [
  '谁最先阵亡？阵亡前发生了什么？',
  '团队受到的伤害主要来自哪些技能？',
  '查看打断、驱散和复活记录',
  '首领在什么时间施放了哪些技能？',
  '开战时，合剂和食物增益分别覆盖了几人？',
  '队员何时使用了爆发药水、蓝药、血药和符文？',
  '回蓝来源有哪些，实收和溢出各多少？',
]
const blank = { base: '', model: '', hasKey: false, stored: false }
/** How long the model has been at it. A slow one looks like a broken one without that. */
function Elapsed({ writing, en }: { writing: boolean; en: boolean }) {
  const [start] = useState(Date.now)
  const [now, tick] = useState(start)
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const said = writing ? (en ? 'Answering ' : '正在回答 ') : en ? 'Waiting ' : '已等待 '
  return (
    <small className="elapsed" role="timer">
      {said + clock(Math.floor((now - start) / 1000))}
    </small>
  )
}
export function Assistant({
  f,
  seek,
  query,
  close,
  hidden,
}: Replay & { hidden: boolean; query: Query; close: () => void }) {
  const [settings, set] = useState<Provider>(blank),
    [form, configure] = useState(false),
    [question, write] = useState(''),
    [answer, reply] = useState(''),
    [error, warn] = useState(''),
    [busy, wait] = useState(false)
  const [key, secret] = useState(''),
    [base, address] = useState(''),
    [model, choose] = useState(''),
    [remember, persist] = useState(false)
  const [cleared, confirmClear] = useState(false)
  const [local, offline] = useState(false)
  const asking = useRef(false)
  const problem = useRef<HTMLDivElement>(null)
  // It stands below everything, and with an answer above it that is out of sight.
  useEffect(() => {
    problem.current?.scrollIntoView({ block: 'nearest' })
  }, [error, busy])
  const locale = currentLocale()
  const preview = useMemo(
    () => evidence(f, query, question, hidden).preview,
    [f, query, question, hidden, locale],
  )
  // Approval covers this exact preview, model and endpoint for a single send.
  const outbound = useMemo(() => ({
    text: preview, base: settings.base, model: settings.model, locale,
  }), [preview, settings, locale, question])
  const [approved, approve] = useState<typeof outbound | null>(null)
  const canSend = !!question.trim() && approved === outbound
  function apply(p: Provider) {
    approve(null)
    set(p)
    address(p.base)
    choose(p.model)
    secret('')
    persist(p.stored)
  }
  useEffect(() => {
    window.lens
      ?.settings()
      .then(apply)
      .catch((e) => warn(hostError(e)))
    const deaf = window.lens?.onAnswer((text) => {
      if (asking.current) reply(text)
    })
    return () => {
      deaf?.()
      void window.lens?.cancel()
    }
  }, [])
  async function save() {
    if (!window.lens || busy) return
    wait(true)
    confirmClear(false)
    try {
      apply(await window.lens.configure({ base, model, key, remember }))
      configure(false)
      warn('')
    } catch (e) {
      warn(hostError(e))
    } finally {
      wait(false)
    }
  }
  async function forget() {
    if (!window.lens || busy) return
    wait(true)
    warn('')
    confirmClear(false)
    try {
      apply(await window.lens.forget())
      confirmClear(true)
    } catch {
      // The host may still have a saved configuration. Keep the fields intact
      // for retry and don't echo filesystem paths from a native deletion error.
      warn(locale === 'en'
        ? 'Could not clear settings and key. Check that the settings file is writable and try again.'
        : '无法清除配置与密钥。请检查配置文件是否被占用或只读，然后重试。')
    } finally {
      wait(false)
    }
  }
  async function submit() {
    if (!settings.model) {
      configure(true)
      return
    }
    if (!window.lens || busy || !canSend) return
    approve(null)
    warn('')
    wait(true)
    reply('')
    offline(false)
    asking.current = true
    try {
      reply(await window.lens.ask({ ...outbound, reviewed: true }))
    } catch (e) {
      // What has come of the answer until then stays.
      warn(hostError(e))
    } finally {
      asking.current = false
      wait(false)
    }
  }
  // A time leads out of the dialog, which ends the request. While the answer is written it is text.
  const rich = (s: string) =>
    s.split(/((?<![−-])\b\d{1,3}:\d{2}(?:\.\d{1,3})?\b)/).map((part, i) => {
      if (i % 2 === 0 || busy) return part
      const [m, v] = part.split(':').map(Number),
        t = m * 60 + v
      return t <= f.duration && v < 60 ? (
        <button key={i} className="stamp" onClick={() => seek(t)}>
          {part}
        </button>
      ) : (
        part
      )
    })
  return (
    <Modal
      close={close}
      title={
        <>
          <Sparkles />
          <span>复盘助手</span>
          <small>{fightName(f)}</small>
        </>
      }
    >
      <div className="assistant" onChangeCapture={cleared ? () => confirmClear(false) : undefined}>
        {form ? (
          <>
            <div className="providerRow">
              <button
                className="more"
                disabled={busy}
                onClick={() => {
                  apply(settings)
                  confirmClear(false)
                  configure(false)
                  warn('')
                }}
              >
                <ArrowLeft />
                返回
              </button>
              <b>接入自己的模型</b>
            </div>
            <p>支持兼容 Chat Completions 的服务，包括本机 HTTP 服务。</p>
            <label>
              API 基础地址
              <input
                placeholder="https://…/v1 或 http://127.0.0.1:端口/v1"
                disabled={busy}
                value={base}
                onChange={(e) => {
                  secret('')
                  address(e.target.value)
                }}
                autoComplete="off"
              />
            </label>
            <label>
              模型编号
              <input
                placeholder="服务商提供的模型名称"
                disabled={busy}
                value={model}
                onChange={(e) => choose(e.target.value)}
              />
            </label>
            <label>
              API Key
              <input
                type="password"
                disabled={busy}
                placeholder={
                  settings.hasKey && base === settings.base
                    ? '已配置，留空沿用'
                    : '仅无鉴权的服务可留空'
                }
                value={key}
                autoComplete="off"
                onChange={(e) => secret(e.target.value)}
              />
            </label>
            <label className="option">
              <input
                type="checkbox"
                disabled={busy}
                checked={remember}
                onChange={(e) => persist(e.target.checked)}
              />
              {locale === 'en'
                ? 'Remember settings using the system key store'
                : '使用系统密钥存储记住配置'}
            </label>
            <div className="providerRow">
              <button className="more" disabled={busy || !window.lens} onClick={forget}>
                清除配置与密钥
              </button>
              <div className="grow" />
              <button className="gold" disabled={busy || !window.lens} onClick={save}>
                保存设置
              </button>
            </div>
            {cleared && <p role="status">已清除配置</p>}
          </>
        ) : (
          <>
            {window.lens && (
              <div className="providerRow">
                {settings.model && (
                  <>
                    <ShieldCheck />
                    <span data-raw="provider">{settings.model + ' · ' + settings.base}</span>
                  </>
                )}
                <div className="grow" />
                <button className="more" disabled={busy} onClick={() => configure(true)}>
                  <Settings2 />
                  模型设置
                </button>
              </div>
            )}
            <div className="quickPrompts">
              {(f.result === 'wipe' ? ['本场团灭的主要原因是什么？', ...starters] : starters).map((s) => (
                <button
                  key={s}
                  disabled={busy}
                  onClick={() => {
                    write(t(s))
                    reply(tips(f, query, s, hidden))
                    offline(true)
                    warn('')
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
            {answer ? (
              <article className="answer">
                <b>{local ? '本地速查 · 队员已匿名' : '模型回答'}</b>
                <span data-raw="true">{rich(local && currentLocale() === 'zh-TW' ? t(answer) : answer)}</span>
              </article>
            ) : null}
            <textarea
              value={question}
              disabled={busy}
              maxLength={1200}
              aria-label={locale === 'en' ? 'Question about this fight' : t('战斗问题')}
              placeholder={t('例如，第一次减员前有没有连续命中？')}
              onChange={(e) => write(e.target.value)}
            />
            {window.lens && (
              <details>
                <summary>预览将发送的内容 · {preview.length.toLocaleString()} 字符</summary>
                <pre>{preview}</pre>
              </details>
            )}
            {window.lens && settings.model && !busy ? (
              <div className="send-review">
                <p>
                  {locale === 'en'
                    ? 'Sends your question, redacted summary, and event samples to the endpoint below (provider billing may apply).'
                    : '会把你的问题、脱敏摘要和事件样本发给下面的服务（按服务商计费）。'}
                </p>
                <code>{settings.base}</code>
                <label>
                  <input
                    type="checkbox"
                    className="approve-send"
                    checked={approved === outbound}
                    disabled={!question.trim()}
                    onChange={(event) => approve(event.currentTarget.checked ? outbound : null)}
                  />
                  <span>{locale === 'en'
                    ? 'I’ve checked this preview and have permission to share any teammate data in it.'
                    : '我已核对本次发送内容，涉及其他玩家的数据已取得分享许可。'}</span>
                </label>
              </div>
            ) : null}
            <div className="providerRow">
              <button
                className={window.lens ? 'more' : 'gold'}
                disabled={busy || !question.trim()}
                onClick={() => {
                  reply(tips(f, query, question, hidden))
                  offline(true)
                  warn('')
                }}
              >
                在本机速查
              </button>
              <div className="grow" />
              {!window.lens ? (
                <small>联网问答仅在桌面版提供</small>
              ) : busy ? (
                <>
                  <Elapsed writing={!!answer} en={locale === 'en'} />
                  <button className="gold" onClick={() => window.lens?.cancel()}>
                    <LoaderCircle />
                    停止生成
                  </button>
                </>
              ) : (
                <button
                  className="gold"
                  disabled={!!settings.model && !canSend}
                  onClick={submit}
                >
                  <Send />
                  {settings.model ? '发送给模型' : '配置 AI 服务'}
                </button>
              )}
            </div>
          </>
        )}
        {error && <div ref={problem} className="warn" role="alert">{error}</div>}
      </div>
    </Modal>
  )
}

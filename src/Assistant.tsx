import { currentLocale, t } from './locale.ts'
import { useMemo, useEffect, useState } from 'react'
import { Settings2, ShieldCheck, Send, LoaderCircle, Sparkles, ArrowLeft } from 'lucide-react'
import type { Replay } from './Battle.tsx'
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
]
const blank = { base: '', model: '', hasKey: false, stored: false }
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
      .catch((e) => warn(e.message))
    return () => {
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
      warn((e as Error).message)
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
    try {
      reply(await window.lens.ask({ ...outbound, reviewed: true }))
    } catch (e) {
      warn((e as Error).message)
    } finally {
      wait(false)
    }
  }
  const rich = (s: string) =>
    s.split(/((?<![−-])\b\d{1,3}:\d{2}(?:\.\d{1,3})?\b)/).map((part, i) => {
      if (i % 2 === 0) return part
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
          <small>{f.name}</small>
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
            <p>支持兼容 Chat Completions 的服务，包括本机 HTTP 服务。保存时不会发出请求。</p>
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
            <div className="providerRow">
              <ShieldCheck />
              <span data-raw={settings.model ? 'provider' : undefined}>
                {settings.model ? settings.model + ' · ' + settings.base : '本地速查可直接使用'}
              </span>
              <div className="grow" />
              {window.lens && (
                <button className="more" disabled={busy} onClick={() => configure(true)}>
                  <Settings2 />
                  模型设置
                </button>
              )}
            </div>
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
                <b>{local ? '本地速查 · 队员已匿名' : '模型回答 · 请对照原始记录'}</b>
                <span data-raw="true">{rich(local && currentLocale() === 'zh-TW' ? t(answer) : answer)}</span>
              </article>
            ) : (
              <p>
                选择上方问题即可离线查询，点击结果中的时间可回放。也可以先用「事件查找」筛选记录，再发送给模型分析。
              </p>
            )}
            <textarea
              value={question}
              disabled={busy}
              maxLength={1200}
              aria-label={locale === 'en' ? 'Question about this fight' : t('战斗问题')}
              placeholder={t('例如，第一次减员前有没有连续命中？')}
              onChange={(e) => write(e.target.value)}
            />
            <details>
              <summary>预览将发送的内容 · {preview.length.toLocaleString()} 字符</summary>
              <pre>{preview}</pre>
            </details>
            {window.lens && settings.model && !busy ? (
              <div className="send-review">
                <p>
                  {locale === 'en'
                    ? 'Send the question, masked summary and event samples to the service below. Charges may apply.'
                    : '将问题、隐藏姓名的摘要和事件样本发送至以下服务，可能产生费用。'}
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
                    ? 'I reviewed this request and have permission to share any other players’ data.'
                    : '我已核对本次发送内容，涉及其他玩家的数据已取得分享许可。'}</span>
                </label>
              </div>
            ) : !busy ? (
              <p>{locale === 'en' ? 'Local answers stay on this computer.' : '本机速查不会向外部服务发送数据。'}</p>
            ) : null}
            <div className="providerRow">
              <button
                className="more"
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
                <button className="gold" onClick={() => window.lens?.cancel()}>
                  <LoaderCircle />
                  停止生成
                </button>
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
        {error && <div className="warn" role="alert">{error}</div>}
      </div>
    </Modal>
  )
}

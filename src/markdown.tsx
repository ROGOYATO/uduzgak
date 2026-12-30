import type { ReactNode } from 'react'

/** Shows the Markdown people write most: headings, lists, checkboxes, quotes, code, bold, italic and links. */
const inline = /`([^`]+)`|\*\*(.+?)\*\*|(?<![\w*])[*_](\S(?:.*?\S)?)[*_](?![\w*])|\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>)]*[^\s<>).,!?:;])/

function spans(text: string): ReactNode {
  const match = inline.exec(text)
  if (!match) {return text}
  const [all, code, bold, italic, label, target, address] = match
  const href = target ?? address
  let node: ReactNode = all
  if (code) {node = <code>{code}</code>}
  else if (bold) {node = <strong>{spans(bold)}</strong>}
  else if (italic) {node = <em>{spans(italic)}</em>}
  else if (/^(https?:|mailto:)/.test(href)) {node = <a href={href} target="_blank" rel="noreferrer">{label ?? address}</a>}
  return <>{text.slice(0, match.index)}{node}{spans(text.slice(match.index + all.length))}</>
}

const item = /^(\s*)(?:[-*+]|(\d+)[.)])\s+(?:\[([ xX/])\]\s+)?(.*)$/

function list(lines: Array<string>): ReactNode {
  const [, indent, number] = item.exec(lines[0]) ?? []
  const entries: Array<{ text: string; mark?: string; nested: Array<string> }> = []
  for (const line of lines) {
    const match = item.exec(line)
    if (match && match[1].length <= indent.length) {entries.push({ text: match[4], mark: match[3], nested: [] })}
    else if (match) {entries.at(-1)?.nested.push(line)}
    else {
      const last = entries.at(-1)
      if (last?.nested.length) {last.nested.push(line)} else if (last) {last.text += ' ' + line.trim()}
    }
  }
  const children = entries.map((entry, index) => <li key={index} data-check={entry.mark !== undefined}>
    {entry.mark !== undefined && <input type="checkbox" disabled readOnly checked={/x/i.test(entry.mark)} aria-label={entry.text} />}
    {spans(entry.text)}{entry.nested.length > 0 && list(entry.nested)}
  </li>)
  return number ? <ol start={Number(number)}>{children}</ol> : <ul>{children}</ul>
}

const headings = ['h2', 'h3', 'h4', 'h5', 'h6'] as const

function block(lines: Array<string>): ReactNode {
  const heading = /^(#{1,6})\s+(.*?)\s*#*$/.exec(lines[0])
  if (heading) {
    // The page already has an h1.
    const Tag = headings[Math.min(heading[1].length, headings.length) - 1]
    return <><Tag>{spans(heading[2])}</Tag>{lines.length > 1 && block(lines.slice(1))}</>
  }
  if (/^(-{3,}|\*{3,})$/.test(lines[0])) {return <hr />}
  if (lines[0].startsWith('>')) {return <blockquote>{block(lines.map(line => line.replace(/^>\s?/, '')))}</blockquote>}
  if (item.test(lines[0])) {return list(lines)}
  const next = lines.findIndex((line, index) => index > 0 && (item.test(line) || /^(#{1,6}\s|>)/.test(line)))
  if (next > 0) {return <>{block(lines.slice(0, next))}{block(lines.slice(next))}</>}
  return <p>{lines.map((line, index) => <span key={index}>{index > 0 && '\n'}{spans(line)}</span>)}</p>
}

export function Markdown({ text }: { text: string }) {
  const blocks: Array<ReactNode> = []
  let lines: Array<string> = []
  let code: Array<string> | undefined
  function flush() {
    if (lines.length) {blocks.push(block(lines))}
    lines = []
  }
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('```')) {
      if (code) {blocks.push(<pre><code>{code.join('\n')}</code></pre>)}
      flush()
      code = code ? undefined : []
    } else if (code) {code.push(line)}
    else if (line.trim()) {lines.push(line)}
    else {flush()}
  }
  flush()
  if (code) {blocks.push(<pre><code>{code.join('\n')}</code></pre>)}
  return <div className="markdown">{blocks.map((content, index) => <div key={index}>{content}</div>)}</div>
}

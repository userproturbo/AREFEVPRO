import { Fragment, type ReactNode, type CSSProperties } from "react";
import type { JSONContent } from "@tiptap/core";
import { codeToHtml } from "shiki";
import { isBlockType, languages, safeLink } from "@/content/editor/blocks";
import { CopyCode } from "./copy-code";
import { SpecialBlock } from "./special";

async function renderNode(node: JSONContent, key: number): Promise<ReactNode> {
  const content = (node.content ?? []).reduce<JSONContent[]>((nodes, child) => {
    const previous = nodes.at(-1);
    if (previous?.type === "text" && child.type === "text" && JSON.stringify(previous.marks) === JSON.stringify(child.marks)) {
      nodes[nodes.length - 1] = { ...previous, text: (previous.text ?? "") + (child.text ?? "") };
    } else nodes.push(child);
    return nodes;
  }, []);
  const children = await Promise.all(content.map(renderNode));
  if (node.type === "text" || node.type === "hardBreak") {
    let text: ReactNode = node.type === "hardBreak" ? <br /> : node.text;
    for (const mark of node.marks ?? []) {
      switch (mark.type) {
        case "bold": text = <strong>{text}</strong>; break;
        case "italic": text = <em>{text}</em>; break;
        case "underline": text = <u>{text}</u>; break;
        case "strike": text = <s>{text}</s>; break;
        case "code": text = <code>{text}</code>; break;
        case "link": if (safeLink(mark.attrs?.href)) text = <a href={mark.attrs.href} target={mark.attrs.target === "_blank" ? "_blank" : undefined} rel="noopener noreferrer nofollow">{text}</a>; break;
      }
    }
    return <Fragment key={key}>{text}</Fragment>;
  }
  if (node.type && isBlockType(node.type)) return <SpecialBlock key={key} type={node.type} attrs={node.attrs ?? {}} />;
  switch (node.type) {
    case "doc": return <Fragment key={key}>{children}</Fragment>;
    case "paragraph": return <p key={key}>{children}</p>;
    case "heading": {
      const Heading = `h${node.attrs?.level ?? 2}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
      return <Heading key={key}>{children}</Heading>;
    }
    case "bulletList": return <ul key={key}>{children}</ul>;
    case "orderedList": return <ol key={key} start={node.attrs?.start ?? 1}>{children}</ol>;
    case "listItem": return <li key={key}>{children}</li>;
    case "blockquote": return <blockquote key={key}>{children}</blockquote>;
    case "horizontalRule": return <hr key={key} />;
    case "table": {
      // Match Tiptap's first-row column layout, including merged cells.
      const widths = (node.content?.[0]?.content ?? []).flatMap((cell) =>
        Array.from({ length: cell.attrs?.colspan ?? 1 }, (_, index) => cell.attrs?.colwidth?.[index] as number | undefined));
      const total = widths.reduce<number>((sum, width) => sum + (width ?? 25), 0);
      const style = widths.length && widths.every(Boolean) ? { width: total } : { minWidth: total };
      return <div key={key} className="article-table"><table style={style}>
        <colgroup>{widths.map((width, index) => <col key={index} style={width ? { width } : { minWidth: 25 }} />)}</colgroup>
        <tbody>{children}</tbody></table></div>;
    }
    case "tableRow": return <tr key={key}>{children}</tr>;
    case "tableCell": return <td key={key} colSpan={node.attrs?.colspan} rowSpan={node.attrs?.rowspan} style={{ textAlign: node.attrs?.align as CSSProperties["textAlign"] }}>{children}</td>;
    case "tableHeader": return <th key={key} colSpan={node.attrs?.colspan} rowSpan={node.attrs?.rowspan} style={{ textAlign: node.attrs?.align as CSSProperties["textAlign"] }}>{children}</th>;
    case "codeBlock": {
      const source = (node.content ?? []).map((part) => part.text ?? "").join("");
      const language = languages.includes(node.attrs?.language) ? node.attrs?.language : "text";
      let rendered: ReactNode;
      try {
        const html = await codeToHtml(source, { lang: language || "text", theme: "github-dark" });
        rendered = <div dangerouslySetInnerHTML={{ __html: html }} />;
      } catch {
        rendered = <pre><code>{source}</code></pre>;
      }
      return <figure key={key} className="code-block" data-lines={node.attrs?.lineNumbers !== false}>
        <figcaption><span>{node.attrs?.filename || language || "Код"}</span><CopyCode source={source} /></figcaption>
        {rendered}
      </figure>;
    }
    default: return <p key={key}>Неподдерживаемый блок.</p>;
  }
}
export async function DocumentRenderer({ document }: { document: JSONContent }) {
  return <div className="article-body advanced-document">{await renderNode(document, 0)}</div>;
}

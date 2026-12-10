"use client";
import Image from "next/image";
import { mediaUrl } from "@/content/media";
import katex from "katex";
import { blockRegistry, informationKinds, validBlock, type BlockType } from "@/content/editor/blocks";
import { BalanceRobot } from "./robot";
import { Diagram } from "./diagram";

export function SpecialBlock({ type, attrs }: { type: BlockType; attrs: Record<string, unknown> }) {
  if (!validBlock(type, attrs)) return <p>Блок «{blockRegistry[type].title}» недоступен.</p>;
  switch (type) {
    case "informationBlock": return <aside className={`information-block information-${attrs.kind}`}>
      <strong>{informationKinds[attrs.kind as keyof typeof informationKinds]}</strong><p>{String(attrs.text)}</p>
    </aside>;
    case "diagramBlock": return <Diagram source={String(attrs.source)} caption={String(attrs.caption)} />;
    case "mathBlock": {
      let html;
      try { html = katex.renderToString(String(attrs.source), { displayMode: true, trust: false, strict: "error", throwOnError: true, maxExpand: 200, maxSize: 20 }); }
      catch { return <figure><figcaption>{String(attrs.caption)}</figcaption><pre>{String(attrs.source)}</pre><p>Формула содержит неподдерживаемый синтаксис.</p></figure>; }
      return <figure className="math-block"><figcaption>{String(attrs.caption)}</figcaption><div dangerouslySetInnerHTML={{ __html: html }} /></figure>;
    }
    case "imageBlock": return <figure className="article-image-block" data-width={String(attrs.width)}>
      <Image src={mediaUrl(String(attrs.mediaId))} alt={String(attrs.alt)} width={2560} height={2560} unoptimized />
      {attrs.caption ? <figcaption>{String(attrs.caption)}</figcaption> : null}
    </figure>;
    case "interactiveBlock": return <BalanceRobot initialAngle={Number(attrs.initialAngle)} />;
  }
}

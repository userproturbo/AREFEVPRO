import type { Post } from "@/content/model";

export function ArticleBody({ body }: { body: Post["body"] }) {
  return (
    <div className="article-body">
      {body.map(({ title, blocks }, sectionIndex) => (
        <section key={sectionIndex}>
          {title && <h2>{title}</h2>}
          {blocks.map((block, index) => block.type === "paragraph"
            ? <p key={index}>{block.text}</p>
            : <ul key={index}>{block.items.map((item, itemIndex) => <li key={itemIndex}>{item}</li>)}</ul>)}
        </section>
      ))}
    </div>
  );
}

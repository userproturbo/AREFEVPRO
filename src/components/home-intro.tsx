import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { Section } from "@/content/model";
import { sectionPath } from "@/lib/format";
import { Wordmark } from "./wordmark";

export function HomeHero() {
  return (
    <section className="hero" aria-labelledby="home-title">
      <div className="hero-visual" aria-hidden="true">
        <Image src="/art/hero.webp" alt="" fill preload className="hero-image" />
      </div>
      <div className="wrap hero-inner">
        <p className="hero-eyebrow">Персональный<br />технологический портал</p>
        <h1 id="home-title" className="hero-title"><Wordmark /></h1>
        <p className="hero-text">Путешествия, роботы, FPV-дроны, AI<br className="hero-break" /> и личные проекты</p>
        <Link className="button button-primary hero-button" href="#feed">
          Читать блог <ArrowRight size={26} strokeWidth={2} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

export function TopicGrid({ sections }: { sections: readonly Section[] }) {
  return (
    <section className="topic-band" aria-label="Тематические разделы">
      <div className="wrap topic-grid">
        {sections.map((section) => (
          <Link className="topic-card frame" key={section.slug} href={sectionPath(section.slug)}>
            <Image className="topic-art" src={section.artwork} alt="" fill />
            <span className="topic-corner" aria-hidden="true" />
            <div className="topic-copy">
              <h2>{section.title}</h2>
              <p>{section.description}</p>
            </div>
            <span className="topic-arrow" aria-hidden="true"><ArrowRight size={23} strokeWidth={1.5} /></span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export type SectionIcon = "mountains" | "robot" | "drone" | "chip" | "folder";

export interface Section {
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly icon: SectionIcon;
  readonly artwork: string;
  readonly artworkAlt?: string;
}

export interface Cover {
  readonly src: string;
  readonly alt: string;
}

export type ContentBlock =
  | { readonly type: "paragraph"; readonly text: string }
  | { readonly type: "list"; readonly items: readonly string[] };

export interface PostSummary<SectionSlug extends string = string> {
  readonly slug: string;
  readonly section: SectionSlug;
  readonly title: string;
  readonly summary: string;
  readonly publishedOn: `${number}-${number}-${number}`;
  readonly cover: Cover;
}

export interface Post<SectionSlug extends string = string> extends PostSummary<SectionSlug> {
  readonly document?: import("./editor/document").ArticleJSON;
  readonly isDemo: boolean;
  readonly body: readonly {
    readonly title: string;
    readonly blocks: readonly ContentBlock[];
  }[];
}

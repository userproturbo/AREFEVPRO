export type SectionIcon = "mountains" | "robot" | "drone" | "chip" | "folder";

export interface Section {
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly icon: SectionIcon;
  readonly artwork: `/art/${string}`;
}

export interface Cover {
  readonly src: `/art/${string}`;
  readonly alt: string;
}

export type ContentBlock =
  | { readonly type: "paragraph"; readonly text: string }
  | { readonly type: "list"; readonly items: readonly string[] };

export interface Post<SectionSlug extends string = string> {
  readonly slug: string;
  readonly section: SectionSlug;
  readonly title: string;
  readonly summary: string;
  readonly publishedOn: `${number}-${number}-${number}`;
  readonly cover: Cover;
  readonly body: readonly {
    readonly title: string;
    readonly blocks: readonly ContentBlock[];
  }[];
}

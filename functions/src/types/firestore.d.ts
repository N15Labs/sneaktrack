export interface FirestoreDoc {
  data: () => any;
}

export interface FirestoreCollection {
  get: () => Promise<{ docs: FirestoreDoc[] }>;
  doc: (id: string) => {
    update: (data: Record<string, any>) => Promise<void>;
  };
}

export const db: {
  collection: (name: string) => FirestoreCollection;
};

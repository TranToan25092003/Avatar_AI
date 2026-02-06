export type ResponseMetadata = {
  node_source: string;
  tag: string;
};

export type ChatResponse = {
  outputForHuman: string;
  outputScripting: string;
  metadata: ResponseMetadata | null;
  audioData: string | null;
};

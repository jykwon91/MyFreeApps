/** Body of POST /visits/extract-dishes. The transcript is read once by the server and never stored. */
export interface DishExtractionRequest {
  transcript: string;
  place_name?: string | null;
}

/** Body of POST /visits/extract-dishes: the words of a voice memo (never its audio) and the place they were about. */
export interface ExtractDishesRequest {
  transcript: string;
  place_name?: string;
}

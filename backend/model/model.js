import { ChatOllama } from "@langchain/ollama";
import { createReactAgent } from "@langchain/langgraph/prebuilt";
import { parseTrace } from "../utils/model.utiles.js";

import * as z from "zod"
import { tool } from "langchain"

const llm = new ChatOllama({
  model: "llama3.2:3b",
  temperature: 0,
  maxRetries: 2,
  options: {
    low_vram: true,
  },
});

const tools = [];


export const agent = createReactAgent({
  llm: llm,
  tools: tools,
  stateModifier:
    "You are a financial expert. Respond to the users query accurately",
});

export default agent;

import OpenAI from "openai";
import { readFileSync } from 'fs'
import type { ChatCompletionMessageParam } from "openai/resources";

const read = (path : string):string => {
  let response = readFileSync(path,{encoding : 'utf8',flag : 'r'})
  return response
}


async function main() {
  const [, , flag, prompt] = process.argv;
  const apiKey = process.env.OPENROUTER_API_KEY;
  const baseURL =
    process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }
  if (flag !== "-p" || !prompt) {
    throw new Error("error: -p flag is required");
  }

  const client = new OpenAI({
    apiKey: apiKey,
    baseURL: baseURL,
  });
  let messageBuffer: ChatCompletionMessageParam[] = [{ role: "user", content: prompt }];
  while(true){
    const response = await client.chat.completions.create({
      model: "anthropic/claude-haiku-4.5",
      messages: messageBuffer,
      tools: [
        {
          type: "function",
          function: {
            name: "Read",
            description: "Read and return the contents of a file",
            parameters: {
              type: "object",
              properties: {
                file_path: {
                  type: "string",
                  description: "The path to the file to read",
                },
              },
              required: ["file_path"],
            },
          },
        },
      ],
    });
    
    if (!response.choices || response.choices.length === 0) {
      throw new Error("no choices in response");
    }
    
    messageBuffer.push({
        role : "assistant" ,
        content : response.choices[0].message.content,
        tool_calls : response.choices[0].message.tool_calls
    })

    if(response.choices[0].message.tool_calls == undefined || response.choices[0].message.tool_calls.length == 0  ){
      console.log(messageBuffer[messageBuffer.length - 1].content)
      break;
    }
    else{
      const tool_calls = response.choices[0].message.tool_calls ?? []
      for (let tools of tool_calls){
        if(tools.type === "function"){
          if(tools.function.name.toLowerCase() == "read"){
            messageBuffer.push(
              {
                role : "tool",
                tool_call_id : tools.id,
                content : read(JSON.parse(tools.function.arguments)["file_path"])
              }
            )
          }
        }
      }
    }
    
    console.error("Logs from your program will appear here!");
  }

  
}

main();

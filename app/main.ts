import OpenAI from "openai";
import { readFileSync, writeFileSync } from "fs";
import type { ChatCompletionMessageParam } from "openai/resources";
import { execSync } from 'child_process'
import { compileFunction } from "vm";

const read = (path: string): string => {
  let response = readFileSync(path, { encoding: "utf8", flag: "r" });
  return response;
};

const write = (path: string, content: string) => {
  let response = writeFileSync(path, content, {
    encoding: "utf8",
  });

  return response; // obv it is void
};

const runBash = (command : string):string => {
  return execSync(command,{
    encoding : "utf8"
  })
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
  let messageBuffer: ChatCompletionMessageParam[] = [
    { role: "user", content: prompt },
  ];
  while (true) {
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
        {
          type: "function",
          function: {
            name: "Write",
            description: "Write content to a file",
            parameters: {
              type: "object",
              required: ["file_path", "content"],
              properties: {
                file_path: {
                  type: "string",
                  description: "The path of the file to write to",
                },
                content: {
                  type: "string",
                  description: "The content to write to the file",
                },
              },
            },
          },
        },
        {
          type: "function",
          function: {
            name: "Bash",
            description: "Execute a shell command",
            parameters: {
              type: "object",
              required: ["command"],
              properties: {
                command: {
                  type: "string",
                  description: "The command to execute",
                },
              },
            },
          },
        },
      ],
    });

    if (!response.choices || response.choices.length === 0) {
      throw new Error("no choices in response");
    }

    messageBuffer.push({
      role: "assistant",
      content: response.choices[0].message.content,
      tool_calls: response.choices[0].message.tool_calls,
    });

    if (
      response.choices[0].message.tool_calls == undefined ||
      response.choices[0].message.tool_calls.length == 0
    ) {
      console.log(messageBuffer[messageBuffer.length - 1].content);
      break;
    } else {
      const tool_calls = response.choices[0].message.tool_calls ?? [];
      for (let tools of tool_calls) {
        if (tools.type === "function") {
          if (tools.function.name.toLowerCase() == "read") {
            messageBuffer.push({
              role: "tool",
              tool_call_id: tools.id,
              content: read(JSON.parse(tools.function.arguments)["file_path"]),
            });
          } 
          else if (tools.function.name.toLowerCase() == "write") {
            let parsedRes = JSON.parse(tools.function.arguments);
            write(parsedRes["file_path"], parsedRes["content"]);
            messageBuffer.push({
              role: "tool",
              tool_call_id: tools.id,
              content: `Written the content to the file ${parsedRes["file_path"]}`,
            });
          } 
          else if (tools.function.name.toLowerCase() == "bash" ){
            let command = JSON.parse(tools.function.arguments)["command"];
            messageBuffer.push({
              role : "tool",
              tool_call_id : tools.id,
              content : runBash( command ) ?? `Executed ${command} on the termimal`
            })
          }
        }
      }
    }
  }
}

main();

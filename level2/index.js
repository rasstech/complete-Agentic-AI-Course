import express from "express"
import dotenv from "dotenv"
dotenv.config()
import { ChatGoogle } from "@langchain/google";
import { TavilySearch } from "@langchain/tavily";
import {context, createAgent, HumanMessage, tool} from "langchain"
import { ToolNode } from "@langchain/langgraph/prebuilt";
import z from "zod";
import { MessagesAnnotation, messagesDeltaReducer, StateGraph } from "@langchain/langgraph";
const app = express()

const port = process.env.PORT || 5000


 
app.use(express.json())



// ai agent = llm + tools 

const tool1=tool(
    ({email,content})=>{

       return `email sent successfully to ${email} with content ${content}`
    },
    {
        name:"email_send_tool",
        description:"use this tool to send email",
        schema:z.object({
            email:z.string().describe("sender email"),
            content:z.string().describe("mail content for sending")
        })
    }
)




//custom tool

const tool2= tool(
    ({a,b})=>{
       return `addition of ${a} & ${b} is 7`
    },{
        name:"addition_tool",
        description:"use this tool for addition for two numbers",
        schema:z.object({
            a:z.number(),
            b:z.number()
        })
    }
)



const tools=[tool1,tool2]

const apiKey = process.env.GEMINI_API_KEY
if (!apiKey) {
    throw new Error("GEMINI_API_KEY is required to use the Gemini API")
}

const model = new ChatGoogle("gemini-3.5-flash-lite", { apiKey }).bindTools(tools)

const toolNode=new ToolNode(tools)

const agent=async (state)=>{

    const result=await model.invoke(
       state.messages
    )

    return {
        messages:[result]
    }
    
}


const shouldContinue=async (state)=>{
    console.log(state)
    if(state.messages[state.messages.length-1].tool_calls.length>0){
        return "tool_node"
    }else{
        return "__end__"
    }
}

// state=[
//     humanMessage:"",
//     AiMessage:"",
//     toolMessage:"",
//     AiMessages:""
// ]

const graph=new StateGraph(MessagesAnnotation)
.addNode("agent",agent)
.addNode("tool_node",toolNode)
.addEdge("__start__","agent")
.addConditionalEdges("agent",shouldContinue)
.addEdge("tool_node","agent")
.compile()




app.post("/chat", async (req, res) => {
    const { prompt } = req.body

    // invoke with LangChain : automatcally decides when to use tools and when to respond directly
    // const agent = createAgent({
    //     model,
    //     tools:[tool1,tool2],
    //     systemPrompt:"you are a helpful assistant, you have access to tools for sending email and addition of two numbers, use them when needed"    
        
    // })
    // const rs  = await agent.invoke({
    //     messages:[
    //         {
    //             role:"user",
    //             content:prompt
    //         }
    //     ]
    // })
    // console.log(rs.messages)



    // // invoke the graph with the prompt : custom implementation of agent and tool nodes, you can customize the flow of the conversation and how the tools are used
    const result=await graph.invoke({
        messages:[
            {
                role:"user",
                content:prompt
            }
        ]
    })

    console.log(result.messages)
    return res.json(result.messages[result.messages.length-1].content)
      
})

app.listen(port, () => {
    console.log("server started at ", port)
})
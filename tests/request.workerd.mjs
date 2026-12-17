// Run in the Workers runtime without a real token, network call or Telegram message.
import {handle} from "../worker/leads.mjs";

export default {
  async test() {
    const env = {
      BOT_TOKEN:"mock", ID_CHAT:"-100123",
      LEAD_LIMITER:{limit:async()=>({success:true})}
    };
    const form = new Request("https://relay.invalid/api/requests", {
      method:"POST", headers:{Origin:"https://sachenkolabs.tech","Content-Type":"application/json"},
      body:JSON.stringify({name:"Sorbium Test",contact:"test@example.com",lang:"en",website:""})
    });
    let outbound, calls = 0;
    const response = await handle(form,env,async (url,init) => {
      calls++;
      // Construct exactly what fetch will construct, using workerd's Request.
      outbound = new Request(url,init);
      return Response.json({ok:true,result:{message_id:101}});
    });
    if (calls !== 1 || outbound?.method !== "POST" || outbound.redirect !== "manual" ||
        (await outbound.json()).chat_id !== env.ID_CHAT ||
        response.status !== 200 || (await response.json()).delivered !== true) {
      throw new Error("The Workers runtime could not prepare the Telegram POST");
    }
  }
};

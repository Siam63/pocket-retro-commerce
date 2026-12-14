import {drainMeta} from "../../functions/_meta.js";

export default {
  scheduled(_event,env,context) {
    context.waitUntil(drainMeta(env).catch(()=>console.warn("meta tracking: scheduled outbox unavailable")));
  },
};

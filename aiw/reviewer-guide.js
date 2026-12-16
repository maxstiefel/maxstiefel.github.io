"use strict";

// Only illustrative text belongs here. The guide never reads a document, saves
// feedback, or calls the review or question services.
window.ReviewerGuide = (() => {
  const search = {
    title:"Find an answer",
    body:"Open the question tool and set Search in to the relevant section. Search without tokens shows matching passages immediately. If you need an explanation, Request AI answer uses up to three passages. Max reviews new requests before they use tokens.",
    sample:"Which observations were used for validation?",
    action:"Compare the two options",
    result:"Search shows matching text. An AI request can take longer. Choose Check request status to follow it. Neither action posts a comment.",
  };
  const shared = {
    title:"Continue the discussion",
    body:"Open Feedback to jump to a passage that someone reviewed. Choose Reply on a comment, type your response, and select Post comment. People in the room can see it. During testing, suggestions stay in this review.",
    sample:"Which years are included in this comparison?",
    action:"Show a sample reply",
    result:"“I found the years in Table 2. Could we repeat them in the caption so the chart stands on its own?”",
  };
  const comment = {
    title:"Comment on a passage",
    body:"Highlight a phrase and choose Comment on selection. On a phone, press and hold the text, then adjust the selection. The + beside a paragraph opens a comment on the whole passage. Select Post comment when you’re ready to share it.",
    sample:"We compared the estimates with observed values.",
    action:"Show a comment on “observed values”",
    result:"“Which measurements did you use? Please say whether you also used them to fit the model.”",
  };
  const wording = {
    title:"Suggest a change",
    body:"Select an editable paragraph and type your suggestion directly. Changes save automatically and other reviewers can see them. Wait for the save to finish before leaving. Use Show tracked changes to compare wording. For a figure or table, add a comment.",
    sample:"The results of our analysis indicate that errors varied by season.",
    action:"Preview a shorter version",
    result:"Errors varied by season.",
  };
  const destinations={
    climate:{
      name:"ClimateCheck models",
      steps:[
        {
          title:"Explore a model",
          body:"Choose a model from Models. Start with Model guide for the inputs and calculations. Open Validation to see which results have been checked and where the evidence is still limited. Product library covers existing products.",
          sample:"You’re reviewing a flood map. Where can you check how closely it matches observations?",
          action:"Show where to look",
          result:"Open Validation. Look for the comparison data, locations, and dates. A comparison with another model alone cannot tell you how well either model matched an actual flood.",
        },
        {
          title:"Point to the right detail",
          body:"On a model page, choose Comment on a section, then select the heading. You can also highlight text and choose Comment on selection. Check the excerpt, enter your display name, and select Post comment to share your note.",
          sample:"The map legend is confusing.",
          action:"Make the feedback more specific",
          result:"“On the flood depth map near the river, does pale blue mean shallow water or missing data? Please label both in the legend.” Include the layer, location, and period when you can.",
        },
        {
          title:"Follow up with colleagues",
          body:"Open Page discussion to read comments on the current page. Find on page locates the original passage. To continue a thread, select Reply, then Post reply. For all topics, choose Open full discussion.",
          sample:"A colleague has already raised the same question.",
          action:"Show a sample reply",
          result:"“I see it on the historical layer too. Can we use the same legend for both periods?” Replies stay with the original comment. Testing feedback stays in the review.",
        },
        {
          title:"Review the methods",
          body:"In Methods document, choose Open working methods document when available. Select a passage in PDF pages or switch to Working text to comment and suggest wording. You can reopen Reviewer tutorial there for a walkthrough.",
          sample:"A sentence refers to a table on a different page.",
          action:"Show an example",
          result:"Select the sentence and ask for a table number. The shared working document carries the discussion. A downloaded PDF is for reading.",
        },search,
      ],
    },
    manuscript:{
      name:"Manuscript review",
      steps:[
        {
          title:"Read the invited edition",
          body:"Enter your display name before contributing. Use Article contents to jump to a section. Start with the main finding, then check the figures, tables, and limitations. Keep this invitation within the review group.",
          sample:"A conclusion sounds stronger than the result in the table.",
          action:"Choose a starting point",
          result:"Go to the conclusion and select the exact claim. Refer to the table number and row so the authors can check the comparison.",
        },comment,wording,shared,search,
      ],
    },
    methods:{
      name:"Methods review",
      steps:[
        {
          title:"Find a passage",
          body:"Enter your display name. Use Document contents to find a section. If PDF pages is available, select a passage on the page to open Passage review. Working text gives you a continuous view of the editable document.",
          sample:"The caption uses different units from the paragraph above it.",
          action:"Show where to comment",
          result:"Select the paragraph and mention the figure number, page, and units in your note. Use Back to page to return to the PDF.",
        },comment,wording,shared,search,
      ],
    },
    discussion:{
      name:"Model discussion",
      steps:[
        {
          title:"Choose a topic",
          body:"Enter your display name. Use Discussion topics to find the relevant part of the model. Read the existing comments first. This room is for comments and replies on the model.",
          sample:"A wind map differs from the station record.",
          action:"Show a useful question",
          result:"“Does this map show a short gust or a sustained wind speed? I’m comparing the same date and station.” Include the location, layer, units, and model version if you know them.",
        },
        {
          title:"Start a thread",
          body:"Choose Comment beneath the relevant topic. Explain what you saw, why it matters, and any change you recommend. Select Post comment when you’re ready for everyone in this room to read it.",
          sample:"The chart is hard to interpret.",
          action:"Make it more specific",
          result:"“The wind chart uses two shades of blue. Could we label the observed and modeled lines directly so readers can tell them apart?”",
        },{...shared,body:shared.body.replace("a passage","a topic")},search,
      ],
    },
  };
  function element(tag,text,cls) {
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text)el.textContent=text;
    return el;
  }
  function button(text,fn,cls) {
    const b=element("button",text,cls);
    b.type="button";b.onclick=fn;
    return b;
  }
  function launch(kind,trigger) {
    if(document.querySelector(".reviewer-tour[open]"))return;
    const {name,steps}=destinations[kind];
    const dialog=element("dialog",null,"reviewer-tour");
    dialog.setAttribute("aria-labelledby","reviewer-tour-title");
    const top=element("div",null,"rt-top");
    function dismiss(){
      if(!dialog.isConnected)return;
      if(dialog.open)dialog.close();
      dialog.remove();
      if(trigger.isConnected)trigger.focus({preventScroll:true});
    }
    top.append(element("span",name),button("Close",dismiss));
    const progress=element("ol",null,"rt-progress");
    progress.setAttribute("aria-label","Tutorial steps");
    const title=element("h2");title.id="reviewer-tour-title";title.tabIndex=-1;
    const copy=element("p"),stage=element("div",null,"rt-stage"),bottom=element("div",null,"rt-bottom");
    let index=0;
    const back=button("Back",()=>move(index-1)),next=button("Next",()=>index+1<steps.length?move(index+1):dismiss(),"rt-next");
    const position=element("span");
    bottom.append(back,position,next);
    const items=steps.map((s,i)=>{
      const item=element("li");
      const jump=button("",()=>move(i));
      jump.setAttribute("aria-label","Step "+(i+1)+". "+s.title);
      jump.title=s.title;
      item.append(jump);progress.append(item);
      return jump;
    });
    function move(to) {
      if(to<0||to>=steps.length)return;
      index=to;
      const step=steps[index];
      title.textContent=step.title;
      copy.textContent=step.body;
      const response=element("p",step.result,"rt-result");
      response.hidden=true;response.id="rt-result";
      const sample=button(step.action,()=>{
        response.hidden=!response.hidden;
        sample.setAttribute("aria-expanded",String(!response.hidden));
        sample.textContent=response.hidden?step.action:"Hide example";
        if(!response.hidden)response.scrollIntoView({block:"nearest"});
      },"rt-try");
      sample.setAttribute("aria-expanded","false");sample.setAttribute("aria-controls",response.id);
      stage.replaceChildren(element("strong","Practice only · Nothing is sent"),element("p",step.sample),sample,response);
      items.forEach((item,i)=>{
        item.setAttribute("aria-current",index===i?"step":"false");
        item.classList.toggle("rt-past",i<index);
      });
      position.textContent="Step "+(index+1)+" of "+steps.length;
      back.disabled=index===0;
      next.textContent=index+1===steps.length?"Finish":"Next";
      if(dialog.open){title.focus({preventScroll:true});dialog.scrollTop=0;}
    }
    dialog.append(top,progress,title,copy,stage,bottom);
    dialog.addEventListener("close",dismiss,{once:true});
    document.body.append(dialog);
    move(0);
    dialog.showModal();
    title.focus({preventScroll:true});
  }
  function add(host,kind) {
    if(!host||host.querySelector(".reviewer-tour-open"))return;
    const trigger=button("Reviewer tutorial",()=>launch(kind(),trigger),"reviewer-tour-open");
    trigger.setAttribute("aria-haspopup","dialog");
    host.append(trigger);
  }
  // Some older Methods invitations initially connect as discussions. Resolve
  // the actual room from the authenticated reader at the moment of opening.
  add(document.querySelector("#controls .toolbar"),()=>{
    const room=document.querySelector("main");
    return room.classList.contains("methods-document")?"methods":room.classList.contains("discussion")?"discussion":"manuscript";
  });
  return {workspace(nav,landing){
    add(nav,()=>"climate");
    add(landing,()=>"climate");
  }};
})();

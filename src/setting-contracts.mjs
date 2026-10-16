import { z } from 'zod';
const n=(min,max)=>z.number().finite().min(min).max(max),flag=z.boolean();
const empty=z.object({}).strict();
// Preconditions must retain Cargo's exact value, including template-title spaces.
const title=z.string().min(1).max(200).refine(v=>v.trim().length>0);
const style=z.object({style:z.string().regex(/^(bodycopy|h[12]|\.[A-Za-z_][A-Za-z0-9_-]{0,79})$/)}).strict();
const partial=shape=>z.object(shape).strict().partial().refine(v=>Object.keys(v).length>0);
// Observed native UI identifiers, never user-provided selectors.
export const settingDefinitions={
 'site_style.spelling':{panel:'Site Settings',fields:{enabled:['name','editor_spellcheck','check',flag]}},
 'site_style.border':{panel:'Site Settings',section:'Site Border',fields:{width:['id','scrubber/.content,border-width','number',n(0,100)],radius:['id','scrubber/.content,border-radius','number',n(0,100)],margin:['id','scrubber/.content,margin','number',n(0,100)]}},
 'site_style.rule_style':{panel:'Site Settings',section:'Horizontal Rule',fields:{height:['id','scrubber/hr,height','text',z.string().regex(/^\d+(?:\.\d+)?(?:px|rem|em|vh|vw|%)?$/)],margin:['id','scrubber/hrMargin','number',n(0,100)]}},
 'images.zoom':{panel:'Site Settings',section:'Image Settings',fields:{enabled:['name','image_zoom','check',flag]}},
 'scroll.preset':{panel:'Site Settings',section:'Image Settings',fields:{preset:['name','scroll_animation_preset','select',z.enum(['none','scrollAnimationFadeIn','scrollAnimationFadeOut','scrollAnimationFadeInOut','scrollAnimationFlyIn','scrollAnimationFlyOut','scrollAnimationFlyInOut','scrollAnimationScaleIn','scrollAnimationScaleOut','scrollAnimationScaleInOut','scrollAnimationHelix','scrollAnimationConveyor','scrollAnimationRebound','scrollTransitionFadeUp','scrollTransitionScaleUp','scrollAnimationTwistUp','LooseHinge','scrollTransitionBlurIn','scrollTransitionColorIn'])]}},
 'quick_view.settings':{panel:'Site Settings',section:'Quick View Settings',fields:{width:['id','scrubber/.quick-view,width','number',n(1,100)],height:['id','scrubber/.quick-view,height','number',n(1,100)],padding:['id','scrubber/.quick-view,padding','number',n(0,100)],showUi:['name','show_ui','check',flag],captions:['name','captions','check',flag],closeOnScroll:['name','close_on_scroll','check',flag]}},
 'styles.edit':{panel:'Text Styles',style:true,fields:{fontSize:['id','scrubber/{style},font-size','number',n(0.1,100)],lineHeight:['id','scrubber/{style},line-height','number',n(0.1,20)],letterSpacing:['id','scrubber/{style},letter-spacing','number',n(-2,10)]}},
 'styles.variable_axes':{panel:'Text Styles',style:true,fields:{weight:['id','scrubber/axis-wght','number',n(1,1000)],mono:['id','scrubber/axis-MONO','number',n(0,1)],slant:['id','scrubber/axis-slnt-reversed','number',n(-90,90)]}},
 'styles.link_underline':{panel:'Text Styles',section:'More Options',style:true,fields:{enabled:['name','underlineLinks','check',flag]}},
 'seo.preview_image':{panel:'Publish Settings',fields:{mode:['name','site_preview_type','select',z.enum(['screenshot','none'])]}},
 'contact.appearance':{panel:'Publish Settings',fields:{theme:['name','contact_form_theme','select',z.enum(['none','light','dark','auto'])]}},
 'styles.appearance':{panel:'Text Styles',section:'More Options',style:true,fields:{borderWidth:['id','scrubber/{style},border-width','number',n(0,100)],borderRadius:['id','scrubber/{style},border-radius','number',n(0,100)],padding:['id','scrubber/{style},padding','number',n(0,100)],block:['name','displayBlock','check',flag]}},
 'sites.rename':{panel:'Publish Settings',fields:{name:['name','website_title','text',title]}},
 'seo.title':{panel:'Publish Settings',fields:{name:['name','website_title','text',title]}}
};
export const settingContracts=Object.fromEntries(Object.entries(settingDefinitions).map(([id,d])=>[id,{target:d.style?style:empty,value:partial(Object.fromEntries(Object.entries(d.fields).map(([k,v])=>[k,v[3]])))}]));

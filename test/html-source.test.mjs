import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeHTMLAttributeOrder as canonical,actionComparable} from '../src/html-source.mjs';
test('HTML source equivalence accepts unique attribute order without changing content',()=>{
 const a='<column-set id="a" gutter="2" class="layout"><column-unit slot="0"><h1 id="title" class="big">Exact &amp; copy</h1></column-unit></column-set>';
 const b='<column-set class="layout" gutter="2" id="a"><column-unit slot="0"><h1 class="big" id="title">Exact &amp; copy</h1></column-unit></column-set>';
 assert.equal(canonical(a),b);assert.equal(canonical(b),b);assert.equal(actionComparable({action:'code.page_css'},a),a);
 for(const changed of [b.replace('Exact','Changed'),b.replace('gutter="2"','gutter="3"'),b.replace(' class="big"',''),b.replace('&amp;','&'),b+'\n',b.replace('slot="0"',"slot='0'"),b.replace('class="layout"','class="other layout"')])assert.notEqual(canonical(a),canonical(changed));
});
test('HTML comparison keeps raw-text, comments and malformed or duplicate attributes exact',()=>{
 for(const tag of ['script','style','textarea','title','xmp','iframe','noembed','noframes','noscript','plaintext']){
  const a=`<${tag}>literal '<b z="1" a="2">'</${tag}>`,b=`<${tag}>literal '<b a="2" z="1">'</${tag}>`;assert.notEqual(canonical(a),canonical(b));
 }
 for(const s of ['<!-- <b z="1" a="2"> -->','<b z="1" a="2" a="3">','<b z="1" A="2" a="3">','<b z="1" a="unterminated>'])assert.equal(canonical(s),s);
 assert.equal(canonical('<b z="a > b" a="<x>" disabled>'),'<b a="<x>" disabled z="a > b">');
});

test('raw text closing boundaries permit normalization only in subsequent actual markup',()=>{
 assert.equal(canonical('<script>"<b z="1" a="2">"</script><b z="1" a="2">'),'<script>"<b z="1" a="2">"</script><b a="2" z="1">');
 const declaration='<!DOCTYPE x [<!ENTITY example "<b z="1" a="2">"]><b z="1" a="2">';assert.equal(canonical(declaration),declaration);
});

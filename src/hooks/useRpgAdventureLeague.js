import { useCallback, useEffect, useRef, useState } from 'react';
import { getRpgAdventure } from '../services/learningXpService';

export default function useRpgAdventureLeague(playerId, phase) {
  const [state,setState]=useState({data:null,loading:Boolean(playerId),error:false});
  const generation=useRef(0);
  const refresh=useCallback(async()=>{
    if(!playerId)return null;
    const request=++generation.current;
    setState(previous=>({...previous,loading:true,error:false}));
    try {
      const data=await getRpgAdventure(playerId);
      if(request!==generation.current)return null;
      setState({data,loading:false,error:!data});
      return data;
    }catch{
      if(request===generation.current)setState(previous=>({...previous,loading:false,error:true}));
      return null;
    }
  },[playerId]);
  useEffect(()=>{
    generation.current++;
    setState({data:null,loading:Boolean(playerId),error:false});
    if(playerId)void refresh();
    return()=>{generation.current++;};
  },[playerId,refresh]);
  useEffect(()=>{
    if(phase==='result'||phase==='gameover')void refresh();
  },[phase,refresh]);
  useEffect(()=>{
    if(!playerId)return undefined;
    let timer;
    const update=()=>{clearTimeout(timer);timer=setTimeout(()=>void refresh(),350);};
    window.addEventListener('vocabmaster-xp-updated',update);
    return()=>{clearTimeout(timer);window.removeEventListener('vocabmaster-xp-updated',update);};
  },[playerId,refresh]);
  return {...state,refresh};
}

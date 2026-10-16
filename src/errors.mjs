// An observed preservation failure is stronger evidence than a timeout. It
// must never be acknowledged later from the managed property's value alone.
export function preservationError(message){
 const error=new Error(message);error.code='NATIVE_PRESERVATION_FAILED';return error;
}

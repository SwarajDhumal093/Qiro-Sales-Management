const router = require("express").Router();
const pool = require("../config/db");
router.use(require("../middleware/authMiddleware"), require("../middleware/roleMiddleware")("SALES_PERSON", "ADMIN"));
router.get("/", async (req,res,next)=>{
  try {
    const admin=req.user.role==="ADMIN", params=[], conditions=[];
    const add=(value)=>{params.push(value);return "$"+params.length;};
    if(!admin) conditions.push("a.user_id="+add(req.user.id));
    if(admin && req.query.staffId) conditions.push("a.user_id="+add(req.query.staffId));
    if(req.query.date){
      if(typeof req.query.date!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(req.query.date)) return res.status(400).json({message:"Invalid date"});
      conditions.push("(a.checked_in_at AT TIME ZONE 'Asia/Kolkata')::date="+add(req.query.date)+"::date");
    }
    const where=conditions.length?" WHERE "+conditions.join(" AND "):"";
    const result=await pool.query("SELECT a.*, u.name AS user_name FROM salesperson_attendance a JOIN users u ON u.id=a.user_id"+where+" ORDER BY (a.checked_out_at IS NULL) DESC, a.checked_in_at DESC",params);
    res.json({data:result.rows});
  }catch(e){next(e);}
});
router.post("/check-in", require("../middleware/roleMiddleware")("SALES_PERSON"), async(req,res,next)=>{try{const result=await pool.query("INSERT INTO salesperson_attendance(user_id) VALUES($1) RETURNING *",[req.user.id]);res.status(201).json({data:result.rows[0]});}catch(e){if(e.code==='23505') return res.status(409).json({message:"Already checked in"});next(e);}});
router.post("/check-out", require("../middleware/roleMiddleware")("SALES_PERSON"), async(req,res,next)=>{try{const result=await pool.query("UPDATE salesperson_attendance SET checked_out_at=now() WHERE user_id=$1 AND checked_out_at IS NULL RETURNING *",[req.user.id]);if(!result.rowCount)return res.status(409).json({message:"No active check-in"});res.json({data:result.rows[0]});}catch(e){next(e);}});
module.exports=router;

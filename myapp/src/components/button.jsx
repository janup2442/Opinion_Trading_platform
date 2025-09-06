import Button from "@mui/material/Button";


 function ButtonDark({customStyle , text = "View" ,callback}) {
    return(
        <>
            <Button className={`${customStyle}`} sx={{
                backgroundColor:"rgba(255, 255, 255, 0.08)",
                border:"0.5px solid rgba(255, 255, 255, 0.2)",
                fontSize:"1rem",
                fontWeight:"400",
                color:"rgba(255, 255, 255, 0.9)",
                borderRadius:'10px'
            }} onClick={callback}>{text}</Button>
        </>
    )
}

export default ButtonDark
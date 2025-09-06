

function BoxContainer({customStyle,children,height,width}) {
    return(
        <>
            <div  className={`${customStyle}`} style={{
                backgroundColor:"rgba(255, 255, 255, 0.05)",
                border:"0.5px solid rgba(255, 255, 255, 0.2)",
                fontSize:"0.9rem",
                fontWeight:"400",
                color:"rgba(255, 255, 255, 0.9)",
                height:height,
                width:width
            }}>
                {children}
            </div>
        </>
    )
}

export default BoxContainer
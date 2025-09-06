
import BoxContainer from '../../components/box_container'
import WorkOutlineIcon from '@mui/icons-material/WorkOutline';
import PieChartOutlineIcon from '@mui/icons-material/PieChartOutline';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import AttachMoneyIcon from '@mui/icons-material/AttachMoney';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import LocalLibraryIcon from '@mui/icons-material/LocalLibrary';
import SettingsIcon from '@mui/icons-material/Settings';
import SecurityIcon from '@mui/icons-material/Security';
import NotificationsNoneIcon from '@mui/icons-material/NotificationsNone';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutline';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import LanguageIcon from '@mui/icons-material/Language';
import ButtonDark from '../../components/button'
import { Outlet, Route } from 'react-router';
import HomePage from './homePage';
import Navbar from '../../components/navbar';
import Footer from '../../components/footer';

export default function HomePageLayout(params) {
    return (
        <>
            <Navbar/>
            <Outlet/>
            <Footer/>
        </>
    )
}

const Categories = () => {
    return (
        <>
            <div className='py-4 px-2'>
                <p className='fs-3 fw-bold'>
                    Categories
                </p>
                <div className='row row-cols-2 row-cols-md-3 row-cols-lg-4 row-cols-xl-6 justify-content-center '>
                    <IconBox icon={<WorkOutlineIcon />} text={"work"} />
                    <IconBox icon={<PieChartOutlineIcon />} text={"Analytics"} />
                    <IconBox icon={<CalendarTodayIcon />} text={"Calendar"} />
                    <IconBox icon={<AttachMoneyIcon />} text={"FInance"} />
                    <IconBox icon={<FavoriteBorderIcon />} text={"Health"} />
                    <IconBox icon={<LocalLibraryIcon />} text={"Library"} />
                    <IconBox icon={<SettingsIcon />} text={"Setting"} />
                    <IconBox icon={<SecurityIcon />} text={"Security"} />
                    <IconBox icon={<NotificationsNoneIcon />} text={"Alerts"} />
                    <IconBox icon={<ChatBubbleOutlineIcon />} text={"Message"} />
                    <IconBox icon={<StarBorderIcon />} text={"Favorites"} />
                    <IconBox icon={<LanguageIcon />} text={"Global"} />
                </div>
            </div>
        </>
    )
}
const Portfolio = () => {
    const portfolioData = [
        {
            name: "Acme Growth FUnd",
            value: "$8,240",
            status: "Active"
        },
        {
            name: "Tech Momentum",
            value: "$5,120",
            status: "Watch"
        },
        {
            name: "Healthcare ETF",
            value: "$2,460",
            status: "Active"
        },
        {
            name: "Emerging Markets",
            value: "$1,980",
            status: "Paused"
        },
        {
            name: "Green Energy",
            value: "$3,540",
            status: "Active"
        },
    ]
    return (
        <>
            <div className='py-4 px-2'>
                <p className='fs-3 fw-bold'>
                    Portfolio
                </p>
                <div className='vstack gap-3'>
                    {
                        portfolioData.length > 0 ? portfolioData.map((item) => <PortfolioTab dataItem={item} />) : (<h1>lol</h1>)
                    }

                </div>

            </div>
        </>
    )
}

const PortfolioTab = ({ dataItem = { name: "Anup Jaiswal", value: "$1000", status: "Active" } }) => {
    return (
        <>

            <BoxContainer customStyle={"d-flex align-items-center justify-content-between px-4"} height={"150px"}>
                <div>
                    <div className='pb-1 fs-6'>{dataItem.name}</div>
                    <span className='text-secondary'>{dataItem.value}</span>
                </div>
                <div className='d-flex align-items-center'>
                    <span className='badge bg-dark fs-6'>{dataItem.status}</span>
                    <ButtonDark />

                </div>
            </BoxContainer>

        </>
    )
}

const IconBtn = ({ icon }) => {
    return (
        <>
            <button className='border border-0 d-inline py-3 px-3 text-center bg-dark rounded-4 shadow text-light' >
                {icon}
            </button>
        </>
    )
}

const IconBox = ({ icon, text }) => {
    return (
        <>
            <div className='p-0'>
                <BoxContainer customStyle={"d-flex flex-column gap-2 align-items-center justify-content-center m-3"} height={'250px'}>
                    <IconBtn icon={icon} />
                    <span>
                        {text || "Anup"}
                    </span>
                </BoxContainer>
            </div>
        </>
    )
}



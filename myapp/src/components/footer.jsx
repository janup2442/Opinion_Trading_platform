
import XIcon from '@mui/icons-material/X';
import GitHubIcon from '@mui/icons-material/GitHub';
import LinkedInIcon from '@mui/icons-material/LinkedIn';
import Divider from '@mui/material/Divider';
function Footer() {
    return (
        <>
            <footer className='my-5'>
                <div className="container">
                    <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3">
                        <div className="col">
                            <ProboInfo />
                        </div>

                        <div className="col">
                            <SiteMap/>
                        </div>

                        <div className="col">
                           <LegalInfo/>
                        </div>
                    </div>

                    <Divider className='my-4'/>

                    <div className='row row-cols-1 row-cols-md-2'>
                        <div className='col opacity-75 hstack gap-3' style={{
                            fontSize:"0.7rem",
                            fontWeight:'300'
                        }}>
                            <div>
                                © 2025 Probo Labs Pvt. Ltd. All rights reserved.
                            </div>
                            <div>
                                Betting involves risk. If you or someone you know has a gambling problem, please seek help. Responsible Gambling.
                            </div>

                        </div>


                        <div className='col opacity-75 hstack gap-3' style={{
                            fontSize:"0.7rem"
                        }}>
                            <a className='nav-link' href=''>Privacy Policy</a>
                            <a className='nav-link' href=''>Terms & Conditions</a>
                            <a className='nav-link' href=''>
                                AML Policy
                            </a>
                            <a className='nav-link' href=''>
                                Status
                            </a>
                        </div>
                    </div>
          
                </div>
            </footer>
        </>
    )
}


const ProboInfo = () => {
    return (
        <>
            <div className="py-1">
                <p className="fw-bold fs-3">Probo</p>
                <p className="opacity-75" style={{
                    fontWeight: "300",
                    fontSize: "0.9rem"
                }}>
                    Probo is an AI-driven predictive platform offering real-time insights and instant settlements. Trade & bet responsibly — terms apply.
                </p>
                <div className="opacity-50" style={{
                    fontSize: "0.8rem",
                    fontWeight: "200"
                }}>
                    <div>Probo Labs Pvt. Ltd.</div>
                    <div>
                        <span>Reg No.</span>
                        <span>12345678</span>
                    </div>
                    <div>
                        <span>Registerd Office</span>
                        <span>12 Example Street, Mumbai, India</span>
                    </div>
                </div>

            </div>
        </>
    )
}


const SiteMap = ()=>{
    return(
        <>
            <div className="px-2 py-1">
                <div className="row row-cols-2 row-cols-md-3">
                    <div className="col">
                        <p className="fw-semibold">Product</p>
                        <ul className="opacity-75 list-unstyled" style={{
                            fontSize:"0.9rem",
                            fontWeight:"300"
                        }}>
                            <li className="mb-1">Features</li>
                            <li className="mb-1">Pricing</li>
                            <li className="mb-1">Changelog</li>
                        </ul>
                    </div>
                    <div className="col">
                        <p className="fw-semibold">Company</p>
                        <ul className="opacity-75 list-unstyled" style={{
                            fontSize:"0.9rem",
                            fontWeight:"300"
                        }}>
                            <li>About</li>
                            <li>Careers</li>
                            <li>Blog</li>
                        </ul>
                    </div>
                    <div className="col">
                        <p className="fw-semibold">Support</p>
                        <ul className="opacity-75 list-unstyled" style={{
                            fontSize:"0.9rem",
                            fontWeight:"300"
                        }}>
                            <li>Docs</li>
                            <li>Help Center</li>
                            <li>Contact</li>
                        </ul>
                    </div>
                </div>
            </div>
        </>
    )
}

const LegalInfo = ()=>{
    return(
        <>
            <div className="px-2 py-1">
                <p className="fw-semibold">
                    Contact
                </p>
                <div className='opacity-75' style={{
                    fontSize:'0.8rem'
                }}>
                    <div>support@probo.com</div>
                    <div>+91 90000 00000</div>
                    <p className='d-flex gap-4 my-2 opacity-75' style={{

                    }}>
                        <XIcon/>
                        <GitHubIcon/>
                        <LinkedInIcon/>
                    </p>
                    <div className='opacity-75' style={{
                        fontSize:'0.7rem'
                    }}>
                        <div className='fs-6'>Legal</div>
                        <div>Licenced for entertainment betting. Local laws apply.</div>
                    </div>
                </div>
            </div>
        </>
    )
}



export default Footer